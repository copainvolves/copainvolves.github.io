// Modo demonstração: o site inteiro funcionando sem servidor, com dados de exemplo
// guardados no navegador. Repete as regras do banco para a experiência ser a mesma.
// Usado para ver o site antes de criar o Supabase e nos testes de ponta a ponta.
import type { Resultado } from '../lib/chave';
import TIMES from '../data/times.json';
import { validarArquivo } from './supabaseApi';
import type {
  Api, Config, ConfigEditavel, DadosInscricao, DadosPrivados, Inscricao, Papel, Placar, Publico, RegistroAuditoria, Sessao, Torneio,
} from './tipos';

interface Estado {
  config: Config & { email_dono: string };
  convite: string;
  perfis: { id: string; email: string; papel: Papel; senha?: string }[];
  inscricoes: Inscricao[];
  privados: DadosPrivados[];
  arquivos: Record<string, string>;
  torneio: Torneio | null;
  resultados: Resultado[];
  auditoria: RegistroAuditoria[];
  sessao: string | null;
}

const CHAVE = 'copa-involves-demo-v2';
export const CODIGO_DEMO = '123456';
export const EMAIL_DONO_DEMO = 'organizacao.demo@gmail.com';
export const CONVITE_DEMO = 'COPA26';

const falha = (msg: string): never => {
  throw new Error(msg);
};
const agora = () => new Date().toISOString();
const id = () => crypto.randomUUID();

function estadoInicial(): Estado {
  const config: Estado['config'] = {
    pix_chave: 'copa.demo@exemplo.com', pix_nome: 'Organizacao Copa', pix_cidade: 'Florianopolis', pix_banco: 'Nubank',
    whatsapp_org: '+55 48 99999-0000', valor_centavos: 1500, divisao: [60, 30, 10], limite_vagas: 32,
    inscricoes_abertas: true, prazo: '2026-12-16T23:59:00-03:00', data_evento: '2026-12-18T19:00:00-03:00',
    dominio_email: '', email_dono: EMAIL_DONO_DEMO,
  };
  const exemplos: [string, string, string, Inscricao['situacao']][] = [
    ['Bruninho', 'Bruno Costa', 'Real Madrid', 'confirmado'],
    ['Tavares', 'Pedro Tavares', 'Arsenal', 'confirmado'],
    ['Lu', 'Luana Prado', 'Boca Juniors', 'confirmado'],
    ['Gringo', 'Rafael Gringo Souza', 'Bayern de Munique', 'confirmado'],
    ['Mari', 'Mariana Alves', 'Barcelona', 'em_conferencia'],
    ['Dudu', 'Eduardo Lima', 'Milan', 'em_conferencia'],
    ['Kiko', 'Henrique Kiko Ramos', 'Liverpool', 'aguardando_pix'],
    ['Tché', 'Matheus Becker', 'Portugal', 'recusado'],
    ['Japa', 'Lucas Nakamura', 'PSG', 'confirmado'],
    ['Biel', 'Gabriel Martins', 'Juventus', 'aguardando_pix'],
  ];
  const inscricoes: Inscricao[] = [];
  const privados: DadosPrivados[] = [];
  exemplos.forEach(([apelido, nome, time, situacao], k) => {
    const t = TIMES.find((x) => x.nome === time) ?? TIMES[k];
    const ins: Inscricao = {
      id: id(), user_id: id(), apelido, time_id: t.id, situacao, presente: false, manual: false,
      comprovante_em: situacao === 'em_conferencia' ? new Date(Date.now() - (k + 1) * 36e5).toISOString() : null,
      confirmado_em: situacao === 'confirmado' ? agora() : null,
      criado_em: new Date(Date.UTC(2026, 11, 9, 12 + k)).toISOString(),
    };
    inscricoes.push(ins);
    privados.push({
      inscricao_id: ins.id, nome_completo: nome, whatsapp: `(48) 9${8800 + k}-${1000 + k * 37}`,
      comprovante_path: situacao === 'em_conferencia' ? `${ins.user_id}/exemplo.png` : null,
      motivo_recusa: situacao === 'recusado' ? 'Não encontrei o Pix no extrato.' : null,
    });
  });
  return { config, convite: '', perfis: [], inscricoes, privados, arquivos: {}, torneio: null, resultados: [], auditoria: [], sessao: null };
}

export class DemoApi implements Api {
  readonly modo = 'demo' as const;
  private ouvintes = new Set<() => void>();
  private ouvintesSessao = new Set<() => void>();
  private s: Estado;

  constructor(private armazenamento: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) {
    const salvo = this.armazenamento?.getItem(CHAVE);
    this.s = salvo ? (JSON.parse(salvo) as Estado) : estadoInicial();
  }

  /** Volta aos dados de exemplo. */
  reiniciar() {
    this.s = estadoInicial();
    this.salvar();
    this.ouvintesSessao.forEach((cb) => cb());
  }

  private salvar() {
    this.armazenamento?.setItem(CHAVE, JSON.stringify(this.s));
    queueMicrotask(() => this.ouvintes.forEach((cb) => cb()));
  }

  private eu() {
    return this.s.perfis.find((p) => p.id === this.s.sessao) ?? null;
  }
  private exigirLogin() {
    return this.eu() ?? falha('Entre com seu e-mail para continuar.');
  }
  private exigirOrganizador() {
    const p = this.eu();
    if (!p || p.papel === 'jogador') falha('Só a organização pode fazer isso.');
    return p!;
  }
  private auditar(acao: string, alvo: string | null, detalhes: Record<string, unknown> = {}) {
    this.s.auditoria.unshift({ id: this.s.auditoria.length + 1, em: agora(), autor: this.s.sessao, acao, alvo, detalhes });
  }
  private exigirAbertas() {
    if (this.s.torneio) falha('As chaves já foram sorteadas.');
    if (!this.s.config.inscricoes_abertas || Date.now() > Date.parse(this.s.config.prazo)) falha('As inscrições estão fechadas.');
  }
  private validar(d: DadosInscricao, ignorar?: string) {
    if (d.apelido.trim().length < 2 || d.apelido.trim().length > 20) falha('O nome na chave precisa ter de 2 a 20 letras.');
    if (d.nome.trim().length > 80) falha('O nome completo passa de 80 letras.');
    const dig = d.whatsapp.replace(/\D/g, '').length;
    if (d.whatsapp.trim() && (dig < 10 || dig > 13)) falha('Confira o WhatsApp: use DDD e número.');
    if (!TIMES.some((t) => t.id === d.timeId)) falha('Escolha um time da lista.');
    const outros = this.s.inscricoes.filter((i) => i.id !== ignorar);
    if (outros.some((i) => i.time_id === d.timeId)) falha('Esse time já tem dono. Escolha outro.');
    if (outros.some((i) => i.apelido.trim().toLowerCase() === d.apelido.trim().toLowerCase()))
      falha('Esse nome já está na chave. Escolha outro.');
  }
  private ins(idIns: string) {
    return this.s.inscricoes.find((i) => i.id === idIns) ?? falha('Inscrição não encontrada.');
  }
  private priv(idIns: string) {
    return this.s.privados.find((p) => p.inscricao_id === idIns)!;
  }
  private minha() {
    const eu = this.exigirLogin();
    return this.s.inscricoes.find((i) => i.user_id === eu.id) ?? null;
  }

  async sessao(): Promise<Sessao | null> {
    const p = this.eu();
    return p ? { userId: p.id, email: p.email, papel: p.papel } : null;
  }
  aoMudarSessao(cb: () => void) {
    this.ouvintesSessao.add(cb);
    return () => void this.ouvintesSessao.delete(cb);
  }
  async enviarCodigo(email: string, convite = '') {
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) falha('Digite um e-mail válido.');
    const e = email.trim().toLowerCase();
    const novo = !this.s.perfis.some((p) => p.email === e);
    if (novo && e !== this.s.config.email_dono && convite.trim().toUpperCase() !== this.s.convite)
      falha('Código de convite inválido. Peça o código no grupo do campeonato.');
  }
  async verificarCodigo(email: string, codigo: string) {
    if (codigo !== CODIGO_DEMO) falha('Código inválido ou vencido. Peça um novo.');
    const e = email.trim().toLowerCase();
    let p = this.s.perfis.find((x) => x.email === e);
    if (!p) {
      p = { id: id(), email: e, papel: e === this.s.config.email_dono ? 'dono' : 'jogador' };
      this.s.perfis.push(p);
    }
    this.s.sessao = p.id;
    this.salvar();
    this.ouvintesSessao.forEach((cb) => cb());
  }
  async entrarComSenha(email: string, senha: string) {
    const p = this.s.perfis.find((x) => x.email === email.trim().toLowerCase());
    if (!p || !p.senha || p.senha !== senha) falha('E-mail ou senha incorretos. Esqueceu a senha? Use "Primeiro acesso ou esqueci a senha".');
    this.s.sessao = p!.id;
    this.salvar();
    this.ouvintesSessao.forEach((cb) => cb());
  }
  async definirSenha(senha: string) {
    const p = this.eu() ?? falha('Entre com o código antes de criar a senha.');
    if (senha.length < 8) falha('Senha fraca: use pelo menos 8 caracteres, misturando letras e números.');
    if (p.senha === senha) falha('A nova senha precisa ser diferente da anterior.');
    // Só demonstração: no site de verdade a senha fica no Supabase Auth, nunca no navegador.
    p.senha = senha;
    this.salvar();
  }
  async precisaConvite() {
    return this.s.convite !== '';
  }
  async sair() {
    this.s.sessao = null;
    this.salvar();
    this.ouvintesSessao.forEach((cb) => cb());
  }

  async publico(): Promise<Publico> {
    const { email_dono: _, ...config } = this.s.config;
    // Como no banco: visitante não vê chave Pix nem WhatsApp da organização.
    if (!this.eu()) Object.assign(config, { pix_chave: '', pix_nome: '', pix_cidade: '', pix_banco: '', whatsapp_org: '' });
    return structuredClone({ config, inscricoes: this.s.inscricoes, torneio: this.s.torneio, resultados: this.s.resultados });
  }
  async meusDados() {
    if (!this.eu()) return null;
    const m = this.minha();
    return m ? structuredClone(this.priv(m.id)) : null;
  }
  async emailsJogadores() {
    this.exigirOrganizador();
    return Object.fromEntries(this.s.perfis.map((p) => [p.id, p.email]));
  }
  async todosDadosPrivados() {
    this.exigirOrganizador();
    return structuredClone(this.s.privados);
  }
  async auditoria() {
    this.exigirOrganizador();
    return structuredClone(this.s.auditoria);
  }
  aoMudarDados(cb: () => void) {
    this.ouvintes.add(cb);
    return () => void this.ouvintes.delete(cb);
  }

  async fazerInscricao(d: DadosInscricao) {
    const eu = this.exigirLogin();
    this.exigirAbertas();
    if (this.minha()) falha('Você já tem uma inscrição.');
    this.validar(d);
    const ins: Inscricao = {
      id: id(), user_id: eu.id, apelido: d.apelido.trim(), time_id: d.timeId, situacao: 'aguardando_pix', presente: false,
      manual: false, comprovante_em: null, confirmado_em: null, criado_em: agora(),
    };
    this.s.inscricoes.push(ins);
    this.s.privados.push({ inscricao_id: ins.id, nome_completo: d.nome.trim(), whatsapp: d.whatsapp.trim(), comprovante_path: null, motivo_recusa: null });
    this.salvar();
    return ins.id;
  }
  async editarInscricao(d: DadosInscricao) {
    const m = this.minha() ?? falha('Você ainda não tem inscrição.');
    this.validar(d, m.id);
    if (d.apelido.trim() !== m.apelido || d.timeId !== m.time_id) this.exigirAbertas();
    Object.assign(m, { apelido: d.apelido.trim(), time_id: d.timeId });
    Object.assign(this.priv(m.id), { nome_completo: d.nome.trim(), whatsapp: d.whatsapp.trim() });
    this.salvar();
  }
  async cancelarInscricao() {
    const m = this.minha() ?? falha('Você não tem inscrição.');
    this.exigirAbertas();
    if (m.situacao === 'confirmado') falha('Seu pagamento já foi confirmado. Fale com a organização para cancelar e receber o reembolso.');
    this.remover(m.id);
    this.salvar();
  }
  private remover(idIns: string) {
    const p = this.priv(idIns);
    if (p?.comprovante_path) delete this.s.arquivos[p.comprovante_path];
    this.s.inscricoes = this.s.inscricoes.filter((i) => i.id !== idIns);
    this.s.privados = this.s.privados.filter((x) => x.inscricao_id !== idIns);
  }
  async enviarComprovante(arquivo: File) {
    const ext = validarArquivo(arquivo);
    const m = this.minha() ?? falha('Faça a inscrição antes de enviar o comprovante.');
    if (m.situacao === 'confirmado') falha('Seu pagamento já está confirmado.');
    const path = `${m.user_id}/${Date.now()}.${ext}`;
    this.s.arquivos[path] = arquivo.name;
    const p = this.priv(m.id);
    if (p.comprovante_path) delete this.s.arquivos[p.comprovante_path];
    Object.assign(p, { comprovante_path: path, motivo_recusa: null });
    Object.assign(m, { situacao: 'em_conferencia', comprovante_em: agora() });
    this.salvar();
  }
  async linkComprovante(path: string) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300"><rect width="100%" height="100%" fill="#f1f4ee"/><text x="50%" y="45%" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#0d3626">Comprovante de exemplo</text><text x="50%" y="58%" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#4e6157">${(this.s.arquivos[path] ?? path.split('/')[1]).replace(/[<&>]/g, '')}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  async confirmarPagamento(idIns: string) {
    this.exigirOrganizador();
    const m = this.ins(idIns);
    if (m.situacao === 'confirmado') return;
    const n = this.s.inscricoes.filter((i) => i.situacao === 'confirmado').length;
    if (n >= this.s.config.limite_vagas)
      falha(`As ${this.s.config.limite_vagas} vagas já estão preenchidas. Aumente o limite ou deixe o jogador na lista de espera.`);
    Object.assign(m, { situacao: 'confirmado', confirmado_em: agora() });
    const p = this.priv(idIns);
    if (p.comprovante_path) delete this.s.arquivos[p.comprovante_path];
    Object.assign(p, { comprovante_path: null, motivo_recusa: null });
    this.auditar('confirmar_pagamento', idIns, { apelido: m.apelido });
    this.salvar();
  }
  async recusarPagamento(idIns: string, motivo: string) {
    this.exigirOrganizador();
    const m = this.ins(idIns);
    Object.assign(m, { situacao: 'recusado', presente: false, confirmado_em: null });
    this.priv(idIns).motivo_recusa = motivo.trim().slice(0, 200) || null;
    this.auditar('recusar_pagamento', idIns, { apelido: m.apelido, motivo });
    this.salvar();
  }
  async desfazerConfirmacao(idIns: string) {
    this.exigirOrganizador();
    const m = this.ins(idIns);
    Object.assign(m, { situacao: 'aguardando_pix', presente: false, confirmado_em: null });
    this.auditar('desfazer_confirmacao', idIns, { apelido: m.apelido });
    this.salvar();
  }
  async marcarPresenca(idIns: string, presente: boolean) {
    this.exigirOrganizador();
    const m = this.ins(idIns);
    if (presente && m.situacao !== 'confirmado') falha('Só jogador com pagamento confirmado faz check-in.');
    m.presente = presente;
    this.auditar(presente ? 'check_in' : 'desfazer_check_in', idIns, { apelido: m.apelido });
    this.salvar();
  }
  async definirInscricoesAbertas(abertas: boolean) {
    this.exigirOrganizador();
    this.s.config.inscricoes_abertas = abertas;
    this.auditar(abertas ? 'abrir_inscricoes' : 'fechar_inscricoes', null);
    this.salvar();
  }
  async atualizarConfig(c: ConfigEditavel) {
    this.exigirOrganizador();
    const d = c.divisao ?? this.s.config.divisao;
    if (d.length !== 3 || d.some((x) => x < 0) || d.reduce((a, b) => a + b, 0) !== 100)
      falha('Configuração inválida: confira valor, vagas e se a divisão do prêmio soma 100%.');
    Object.assign(this.s.config, c);
    this.auditar('atualizar_config', null, c);
    this.salvar();
  }
  async inscreverManual(d: DadosInscricao, pago: boolean) {
    this.exigirOrganizador();
    if (this.s.torneio) falha('As chaves já foram sorteadas.');
    this.validar(d);
    const ins: Inscricao = {
      id: id(), user_id: null, apelido: d.apelido.trim(), time_id: d.timeId, situacao: 'aguardando_pix', presente: false,
      manual: true, comprovante_em: null, confirmado_em: null, criado_em: agora(),
    };
    this.s.inscricoes.push(ins);
    this.s.privados.push({ inscricao_id: ins.id, nome_completo: d.nome.trim(), whatsapp: d.whatsapp.trim(), comprovante_path: null, motivo_recusa: null });
    this.auditar('inscrever_manual', ins.id, { apelido: ins.apelido, time_id: d.timeId });
    if (pago) await this.confirmarPagamento(ins.id);
    this.salvar();
  }
  async removerInscricao(idIns: string) {
    this.exigirOrganizador();
    if (this.s.torneio?.ordem.includes(idIns)) falha('Esse jogador está na chave. Zere a chave antes de remover.');
    const m = this.ins(idIns);
    this.remover(idIns);
    this.auditar('remover_inscricao', idIns, { apelido: m.apelido });
    this.salvar();
  }
  async sortear() {
    this.exigirOrganizador();
    if (this.s.config.inscricoes_abertas) falha('Feche as inscrições antes de sortear.');
    const prontos = this.s.inscricoes.filter((i) => i.situacao === 'confirmado' && i.presente);
    if (prontos.length < 2) falha('Marque pelo menos 2 jogadores presentes.');
    const ordem = prontos.map((i) => i.id);
    const r = new Uint32Array(ordem.length);
    crypto.getRandomValues(r);
    for (let i = ordem.length - 1; i > 0; i--) {
      const j = r[i] % (i + 1);
      [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
    }
    const jogadores = Object.fromEntries(
      prontos.map((i) => {
        const t = TIMES.find((x) => x.id === i.time_id)!;
        return [i.id, { apelido: i.apelido, time: t.nome, cor: t.cor }];
      }),
    );
    this.s.resultados = [];
    this.s.torneio = { ordem, jogadores, sorteado_em: agora() };
    this.auditar('sortear', null, { ordem });
    this.salvar();
    return ordem.length;
  }
  async zerarChave() {
    this.exigirOrganizador();
    this.s.torneio = null;
    this.s.resultados = [];
    this.auditar('zerar_chave', null);
    this.salvar();
  }
  async lancarPlacar(p: Placar) {
    this.exigirOrganizador();
    const t = this.s.torneio ?? falha('A chave ainda não foi sorteada.');
    if (!t.ordem.includes(p.a) || !t.ordem.includes(p.b) || p.a === p.b) falha('Jogadores inválidos para esta partida.');
    if (p.golsA === p.golsB && !p.penaltis) falha('Empate: diga quem venceu nos pênaltis.');
    const r: Resultado = { chave: p.chave, a: p.a, b: p.b, gols_a: p.golsA, gols_b: p.golsB, penaltis: p.golsA === p.golsB ? p.penaltis : null };
    this.s.resultados = [...this.s.resultados.filter((x) => x.chave !== p.chave), r];
    this.auditar('lancar_placar', p.chave, { ...p });
    this.salvar();
  }
  async apagarPlacar(chave: string) {
    this.exigirOrganizador();
    this.s.resultados = this.s.resultados.filter((x) => x.chave !== chave);
    this.auditar('apagar_placar', chave);
    this.salvar();
  }
  async verConvite() {
    this.exigirOrganizador();
    return this.s.convite;
  }
  async definirConvite(codigo: string) {
    this.exigirOrganizador();
    const v = codigo.trim().toUpperCase();
    if (v && !/^[A-Z0-9-]{4,24}$/.test(v)) falha('O código de convite precisa ter de 4 a 24 letras, números ou hífen.');
    this.s.convite = v;
    this.auditar('definir_convite', null);
    this.salvar();
  }
  async definirPapel(email: string, papel: Exclude<Papel, 'dono'>) {
    if (this.eu()?.papel !== 'dono') falha('Só o dono do torneio muda papéis.');
    const p = this.s.perfis.find((x) => x.email === email.trim().toLowerCase() && x.papel !== 'dono');
    if (!p) falha('Ninguém com esse e-mail entrou no site ainda.');
    p!.papel = papel;
    this.auditar('definir_papel', email, { papel });
    this.salvar();
  }
  async apagarDadosPessoais() {
    if (this.eu()?.papel !== 'dono') falha('Só o dono do torneio apaga os dados pessoais.');
    const n = this.s.privados.filter((p) => p.comprovante_path).length;
    this.s.privados = [];
    this.s.arquivos = {};
    this.auditar('apagar_dados_pessoais', null, { comprovantes: n });
    this.salvar();
    return n;
  }
}

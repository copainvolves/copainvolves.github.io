import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Api, DadosInscricao, DadosPrivados, Papel, Publico, RegistroAuditoria, Sessao } from './tipos';

const CONTATO_VAZIO = { pix_chave: '', pix_nome: '', pix_cidade: '', pix_banco: '', whatsapp_org: '' };

const BUCKET = 'comprovantes';
const TIPOS_ACEITOS: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const TAMANHO_MAXIMO = 5 * 1024 * 1024;

/** Mensagem do banco (já em português) ou uma genérica, sem detalhes internos. */
function erro(e: { message?: string; code?: string } | null): never {
  const msg = e?.message ?? '';
  if (e?.code === 'P0001' || e?.code === '42501') throw new Error(msg);
  // O banco recusa a conta nova sem o convite certo; o Supabase devolve só esta mensagem genérica.
  if (/invalid login credentials/i.test(msg)) throw new Error('E-mail ou senha incorretos. Esqueceu a senha? Use "Primeiro acesso ou esqueci a senha".');
  if (/email not confirmed/i.test(msg)) throw new Error('Termine o primeiro acesso: confirme o código que chegou no e-mail.');
  if (/should be different/i.test(msg)) throw new Error('A nova senha precisa ser diferente da anterior.');
  if (/password should|weak password|at least/i.test(msg)) throw new Error('Senha fraca: use pelo menos 8 caracteres, misturando letras e números.');
  if (/Database error saving new user/i.test(msg)) throw new Error('Código de convite inválido. Peça o código no grupo do campeonato.');
  if (/rate limit|security purposes/i.test(msg)) throw new Error('Muitas tentativas. Espere um minuto e tente de novo.');
  if (/expired|invalid/i.test(msg)) throw new Error('Código inválido ou vencido. Peça um novo.');
  if (/fetch|network/i.test(msg)) throw new Error('Sem conexão com o servidor. Confira a internet e tente de novo.');
  throw new Error('Não deu certo. Tente de novo em instantes.');
}

export function validarArquivo(arquivo: File) {
  if (!TIPOS_ACEITOS[arquivo.type]) throw new Error('Envie o comprovante em PDF, JPG ou PNG.');
  if (arquivo.size > TAMANHO_MAXIMO) throw new Error('O arquivo passa de 5 MB. Envie um print menor.');
  return TIPOS_ACEITOS[arquivo.type];
}

export class SupabaseApi implements Api {
  readonly modo = 'supabase' as const;
  private sb: SupabaseClient;

  constructor(url: string, chavePublica: string) {
    this.sb = createClient(url, chavePublica, { auth: { persistSession: true, detectSessionInUrl: false } });
  }

  private async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) erro(error);
    return data as T;
  }

  private async apagarArquivos(paths: (string | null | undefined)[]) {
    const lista = paths.filter((p): p is string => !!p);
    if (lista.length) await this.sb.storage.from(BUCKET).remove(lista);
  }

  async sessao(): Promise<Sessao | null> {
    const { data } = await this.sb.auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    const { data: perfil } = await this.sb.from('perfis').select('papel').eq('id', u.id).maybeSingle();
    return { userId: u.id, email: u.email ?? '', papel: (perfil?.papel as Papel) ?? 'jogador' };
  }

  aoMudarSessao(cb: () => void) {
    const { data } = this.sb.auth.onAuthStateChange(() => cb());
    return () => data.subscription.unsubscribe();
  }

  async enviarCodigo(email: string, convite = '') {
    const { error } = await this.sb.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, data: { convite: convite.trim().toUpperCase() } },
    });
    if (error) erro(error);
  }

  async verificarCodigo(email: string, codigo: string) {
    const { error } = await this.sb.auth.verifyOtp({ email, token: codigo, type: 'email' });
    if (error) erro(error);
  }

  async entrarComSenha(email: string, senha: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password: senha });
    if (error) erro(error);
  }

  async definirSenha(senha: string) {
    const { error } = await this.sb.auth.updateUser({ password: senha });
    if (error) erro(error);
  }

  async precisaConvite() {
    const { data, error } = await this.sb.rpc('precisa_convite');
    if (error) erro(error);
    return !!data;
  }

  async sair() {
    await this.sb.auth.signOut();
  }

  async publico(): Promise<Publico> {
    const [c, i, t, r] = await Promise.all([
      this.sb.from('config').select('*').single(),
      this.sb.from('inscricoes').select('*').order('criado_em'),
      this.sb.from('torneio').select('ordem, jogadores, sorteado_em').maybeSingle(),
      this.sb.from('resultados').select('chave, a, b, gols_a, gols_b, penaltis'),
    ]);
    for (const x of [c, i, t, r]) if (x.error) erro(x.error);
    // Chave Pix e WhatsApp da organização só para quem entrou no site.
    let contato = CONTATO_VAZIO;
    if ((await this.sb.auth.getSession()).data.session) {
      const k = await this.sb.from('contato').select('pix_chave, pix_nome, pix_cidade, pix_banco, whatsapp_org').maybeSingle();
      if (k.error) erro(k.error);
      if (k.data) contato = k.data;
    }
    return { config: { ...c.data, ...contato }, inscricoes: i.data ?? [], torneio: t.data, resultados: r.data ?? [] };
  }

  async meusDados() {
    const s = await this.sessao();
    if (!s) return null;
    const { data, error } = await this.sb
      .from('dados_privados')
      .select('*, inscricoes!inner(user_id)')
      .eq('inscricoes.user_id', s.userId)
      .maybeSingle();
    if (error) erro(error);
    if (!data) return null;
    const { inscricoes: _, ...dados } = data;
    return dados as DadosPrivados;
  }

  async todosDadosPrivados() {
    const { data, error } = await this.sb.from('dados_privados').select('*');
    if (error) erro(error);
    return (data ?? []) as DadosPrivados[];
  }

  async emailsJogadores() {
    const { data, error } = await this.sb.from('perfis').select('id, email');
    if (error) erro(error);
    return Object.fromEntries((data ?? []).map((p) => [p.id, p.email]));
  }

  async auditoria() {
    const { data, error } = await this.sb.from('auditoria').select('*').order('em', { ascending: false }).limit(200);
    if (error) erro(error);
    return (data ?? []) as RegistroAuditoria[];
  }

  aoMudarDados(cb: () => void) {
    const canal = this.sb.channel('copa');
    for (const table of ['inscricoes', 'torneio', 'resultados', 'config'])
      canal.on('postgres_changes', { event: '*', schema: 'public', table }, cb);
    canal.subscribe();
    return () => void this.sb.removeChannel(canal);
  }

  private args(d: DadosInscricao) {
    return { p_apelido: d.apelido, p_nome: d.nome, p_whatsapp: d.whatsapp, p_time_id: d.timeId };
  }

  fazerInscricao(d: DadosInscricao) {
    return this.rpc<string>('fazer_inscricao', this.args(d));
  }

  async editarInscricao(d: DadosInscricao) {
    await this.rpc('editar_inscricao', this.args(d));
  }

  async cancelarInscricao() {
    await this.apagarArquivos([await this.rpc<string | null>('cancelar_inscricao')]);
  }

  async enviarComprovante(arquivo: File) {
    const ext = validarArquivo(arquivo);
    const s = await this.sessao();
    if (!s) throw new Error('Entre com seu e-mail para continuar.');
    const path = `${s.userId}/${Date.now()}.${ext}`;
    const { error } = await this.sb.storage.from(BUCKET).upload(path, arquivo, { contentType: arquivo.type, upsert: false });
    if (error) erro(error);
    const antigo = await this.rpc<string | null>('enviar_comprovante', { p_path: path });
    await this.apagarArquivos([antigo]);
  }

  async linkComprovante(path: string) {
    const { data, error } = await this.sb.storage.from(BUCKET).createSignedUrl(path, 300);
    if (error) erro(error);
    return data.signedUrl;
  }

  async confirmarPagamento(id: string) {
    await this.apagarArquivos([await this.rpc<string | null>('confirmar_pagamento', { p_inscricao: id })]);
  }
  async recusarPagamento(id: string, motivo: string) {
    await this.rpc('recusar_pagamento', { p_inscricao: id, p_motivo: motivo });
  }
  async desfazerConfirmacao(id: string) {
    await this.rpc('desfazer_confirmacao', { p_inscricao: id });
  }
  async marcarPresenca(id: string, presente: boolean) {
    await this.rpc('marcar_presenca', { p_inscricao: id, p_presente: presente });
  }
  async definirInscricoesAbertas(abertas: boolean) {
    await this.rpc('definir_inscricoes_abertas', { p_abertas: abertas });
  }
  async atualizarConfig(c: Parameters<Api['atualizarConfig']>[0]) {
    await this.rpc('atualizar_config', { p: c });
  }
  async inscreverManual(d: DadosInscricao, pago: boolean) {
    await this.rpc('inscrever_manual', { ...this.args(d), p_pago: pago });
  }
  async removerInscricao(id: string) {
    await this.apagarArquivos([await this.rpc<string | null>('remover_inscricao', { p_inscricao: id })]);
  }
  sortear() {
    return this.rpc<number>('sortear');
  }
  async zerarChave() {
    await this.rpc('zerar_chave');
  }
  async lancarPlacar(p: Parameters<Api['lancarPlacar']>[0]) {
    await this.rpc('lancar_placar', {
      p_chave: p.chave, p_a: p.a, p_b: p.b, p_gols_a: p.golsA, p_gols_b: p.golsB, p_penaltis: p.penaltis,
    });
  }
  async apagarPlacar(chave: string) {
    await this.rpc('apagar_placar', { p_chave: chave });
  }
  async verConvite() {
    return (await this.rpc<string>('ver_convite')) ?? '';
  }
  async definirConvite(codigo: string) {
    await this.rpc('definir_convite', { p_codigo: codigo });
  }
  async definirPapel(email: string, papel: Exclude<Papel, 'dono'>) {
    await this.rpc('definir_papel', { p_email: email, p_papel: papel });
  }
  async apagarDadosPessoais() {
    const paths = await this.rpc<string[]>('apagar_dados_pessoais');
    await this.apagarArquivos(paths);
    return paths.length;
  }
}

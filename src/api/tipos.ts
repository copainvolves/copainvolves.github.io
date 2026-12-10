import type { Resultado } from '../lib/chave';

export type Papel = 'jogador' | 'organizador' | 'dono';
export type Situacao = 'aguardando_pix' | 'em_conferencia' | 'confirmado' | 'recusado';

export interface Config {
  pix_chave: string;
  pix_nome: string;
  pix_cidade: string;
  pix_banco: string;
  whatsapp_org: string;
  valor_centavos: number;
  divisao: number[];
  limite_vagas: number;
  inscricoes_abertas: boolean;
  prazo: string;
  data_evento: string;
  dominio_email: string;
}

export interface Inscricao {
  id: string;
  user_id: string | null;
  apelido: string;
  time_id: number;
  situacao: Situacao;
  presente: boolean;
  manual: boolean;
  comprovante_em: string | null;
  confirmado_em: string | null;
  criado_em: string;
}

export interface DadosPrivados {
  inscricao_id: string;
  nome_completo: string;
  whatsapp: string;
  comprovante_path: string | null;
  motivo_recusa: string | null;
}

export interface JogadorSorteado {
  apelido: string;
  time: string;
  cor: string;
}

export interface Torneio {
  ordem: string[];
  jogadores: Record<string, JogadorSorteado>;
  sorteado_em: string;
}

export interface Publico {
  config: Config;
  inscricoes: Inscricao[];
  torneio: Torneio | null;
  resultados: Resultado[];
}

export interface Sessao {
  userId: string;
  email: string;
  papel: Papel;
}

export interface RegistroAuditoria {
  id: number;
  em: string;
  autor: string | null;
  acao: string;
  alvo: string | null;
  detalhes: Record<string, unknown>;
}

export interface DadosInscricao {
  apelido: string;
  nome: string;
  whatsapp: string;
  timeId: number;
}

export interface Placar {
  chave: string;
  a: string;
  b: string;
  golsA: number;
  golsB: number;
  penaltis: 'a' | 'b' | null;
}

export type ConfigEditavel = Partial<
  Pick<Config, 'pix_chave' | 'pix_nome' | 'pix_cidade' | 'pix_banco' | 'whatsapp_org' | 'valor_centavos' | 'divisao' | 'limite_vagas' | 'prazo'>
>;

/** Tudo que o site faz com o servidor. Duas implementações: Supabase e demonstração. */
export interface Api {
  readonly modo: 'supabase' | 'demo';

  sessao(): Promise<Sessao | null>;
  aoMudarSessao(cb: () => void): () => void;
  /** O convite só é exigido para criar conta; quem já entrou antes pode deixar vazio. */
  enviarCodigo(email: string, convite?: string): Promise<void>;
  verificarCodigo(email: string, codigo: string): Promise<void>;
  /** Login normal, depois do primeiro acesso. */
  entrarComSenha(email: string, senha: string): Promise<void>;
  /** Cria ou troca a senha de quem acabou de entrar com o código. */
  definirSenha(senha: string): Promise<void>;
  /** Se a organização ligou o convite, a tela de primeiro acesso pede o código dele. */
  precisaConvite(): Promise<boolean>;
  sair(): Promise<void>;

  publico(): Promise<Publico>;
  meusDados(): Promise<DadosPrivados | null>;
  todosDadosPrivados(): Promise<DadosPrivados[]>;
  /** E-mail de cada jogador (por user_id), só para a organização. */
  emailsJogadores(): Promise<Record<string, string>>;
  auditoria(): Promise<RegistroAuditoria[]>;
  aoMudarDados(cb: () => void): () => void;

  fazerInscricao(d: DadosInscricao): Promise<string>;
  editarInscricao(d: DadosInscricao): Promise<void>;
  cancelarInscricao(): Promise<void>;
  enviarComprovante(arquivo: File): Promise<void>;
  linkComprovante(path: string): Promise<string>;

  confirmarPagamento(id: string): Promise<void>;
  recusarPagamento(id: string, motivo: string): Promise<void>;
  desfazerConfirmacao(id: string): Promise<void>;
  marcarPresenca(id: string, presente: boolean): Promise<void>;
  definirInscricoesAbertas(abertas: boolean): Promise<void>;
  atualizarConfig(c: ConfigEditavel): Promise<void>;
  inscreverManual(d: DadosInscricao, pago: boolean): Promise<void>;
  removerInscricao(id: string): Promise<void>;
  sortear(): Promise<number>;
  zerarChave(): Promise<void>;
  lancarPlacar(p: Placar): Promise<void>;
  apagarPlacar(chave: string): Promise<void>;
  verConvite(): Promise<string>;
  definirConvite(codigo: string): Promise<void>;
  definirPapel(email: string, papel: Exclude<Papel, 'dono'>): Promise<void>;
  apagarDadosPessoais(): Promise<number>;
}

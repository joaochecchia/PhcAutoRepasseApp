import { File, Paths } from 'expo-file-system';

import { downloadPrivateFile, request } from './client';

/**
 * Consulta veicular completa (bases nacional, estadual e de leilão), comprada no site. O app só lista o que a conta
 * já comprou, acompanha o andamento e mostra o laudo e o PDF; não vende (ver "Consulta completa por placa" no
 * AGENTS.md). Por isso a oferta, a compra e o Pix ou boleto da consulta não estão aqui.
 */
export type FullReportStatus = 'AGUARDANDO_PAGAMENTO' | 'PAGA' | 'CONCLUIDA' | 'ENCERRADA';
export type FullReportBaseStatus = 'PENDENTE' | 'OK' | 'NAO_ENCONTRADO' | 'FALHOU';

export type FullReport = {
  id: string;
  placa: string;
  status: FullReportStatus;
  statusPagamento: string;
  metodo: string;
  /** Texto do backend; com pagamento em aberto ele fala em pagar, e o app troca por texto próprio. */
  mensagem: string;
  /** Presente só enquanto o pagamento está em aberto (indica que é boleto, que compensa em dias). */
  boleto: unknown | null;
  bases: { base: string; titulo: string; status: FullReportBaseStatus }[];
  laudoDisponivel: boolean;
  criadoEm: string;
  pagoEm: string | null;
  concluidoEm: string | null;
};

/** Laudo montado pelo backend com regras fixas (o mesmo conteúdo do PDF); o app só exibe. */
export type ReportTone = 'OK' | 'ATENCAO' | 'CRITICO' | 'NEUTRO';
export type ReportCell = { texto: string; tom: ReportTone };
export type ReportParagraph = { trechos: { texto: string; destaque: boolean }[] };
export type ReportTable = { colunas: string[]; linhas: ReportCell[][]; numericas: number[] };
export type VehicleReport = {
  titulo: string;
  placa: string;
  subtitulo: string;
  parecer: { nivel: 'LIBERADO' | 'PENDENTE' | 'RESTRICAO' | 'INCOMPLETO'; rotulo: string; paragrafos: ReportParagraph[] };
  resumo: ReportTable;
  secoes: { titulo: string; introducao: ReportParagraph[]; tabela: ReportTable | null; notas: ReportParagraph[] }[];
  bases: { nome: string; fontes: string; situacao: string; tom: ReportTone; comprovante: string | null }[];
  observacoes: string[];
  checklistVistoria: string[];
};

/** Lista da conta; a tela de detalhe invalida quando a situação muda. */
export const fullReportsQueryKey = ['full-reports'] as const;

const path = '/placas/consultas-completas';
const one = (id: string) => `${path}/${encodeURIComponent(id)}`;

export const fullReportsApi = {
  /** Da mais recente para a mais antiga. */
  list: (signal?: AbortSignal) => request<FullReport[]>(path, { auth: true, signal }),
  get: (id: string, signal?: AbortSignal) => request<FullReport>(one(id), { auth: true, signal }),
  /** Desiste da consulta com pagamento em aberto (gestão da conta, como desligar a renovação do plano). */
  cancel: (id: string) => request<FullReport>(`${one(id)}/cancelamento`, { method: 'POST', auth: true }),
  report: (id: string, signal?: AbortSignal) => request<VehicleReport>(`${one(id)}/laudo`, { auth: true, signal }),
  /** Baixa o PDF do laudo para o cache e devolve o endereço do arquivo, para abrir a folha de compartilhar. */
  async pdf(id: string, placa: string) {
    const file = new File(Paths.cache, `consulta-completa-${placa.replace(/[^A-Z0-9]/gi, '')}.pdf`);
    const saved = await downloadPrivateFile(`${one(id)}/pdf`, file, 'application/pdf, application/json');
    return saved.uri;
  },
};

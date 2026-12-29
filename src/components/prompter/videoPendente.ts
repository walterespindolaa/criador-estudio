/* VÍDEO QUE FICOU SEM SALVAR (Walter, 29/12/2026: validar o Prompter inteiro).
   Voltar pelo gesto do iPhone ou pelo botão do Android no meio da gravação
   desmonta o player antes do arquivo ficar pronto, e o vídeo sumia sem aviso.
   Agora ele fica guardado aqui (memória da página, some ao recarregar): a tela
   de salvar reabre na próxima vez que o player abrir e a biblioteca mostra um
   aviso com o atalho. Arquivo à parte pra biblioteca não carregar o player. */
export type VideoPendente = { blob: Blob; nome: string; tipo: string; seg: number; rota: string };

let pendente: VideoPendente | null = null;

export function guardarVideoPendente(v: VideoPendente) { pendente = v; }
/** Tira o vídeo da guarda e devolve (o player mostra a tela de salvar). */
export function pegarVideoPendente(): VideoPendente | null {
  const v = pendente; pendente = null; return v;
}
/** Só olha: tem gravação esperando pra ser salva? */
export function videoPendenteDoPrompter(): { rota: string; seg: number; mb: number } | null {
  return pendente ? { rota: pendente.rota, seg: pendente.seg, mb: pendente.blob.size / 1048576 } : null;
}
export function descartarVideoPendenteDoPrompter() { pendente = null; }

//Arquivo: Front_Park/js/pages/vigilante/camera-prova.js
// Regras puras (sem DOM e sem rede) do painel "Câmera ao vivo": a partir da última leitura
// publicada pela demo local (status.json) e do evento achado no GET /eventos-alpr, decide a cor,
// o título e as linhas do card de prova. Fica separado para ser testado com `node --test`.

// situação -> [classe de cor, ícone, rótulo curto] (também usado pelo painel "Leituras da câmera")
export const ESTILO = {
  FUNCIONARIO: ['ok', 'fa-id-badge', 'Funcionário'],
  VISITA_HOJE: ['ok', 'fa-user-check', 'Visita hoje'],
  RESERVA_HOJE: ['ok', 'fa-calendar-check', 'Reserva hoje'],
  FUNCIONARIO_INATIVO: ['warn', 'fa-user-slash', 'Funcionário inativo'],
  VISITANTE_SEM_RESERVA_HOJE: ['warn', 'fa-calendar-xmark', 'Sem reserva hoje'],
  NAO_CADASTRADO: ['bad', 'fa-circle-question', 'Não cadastrada'],
};

export const hora = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

export const PORTA_PADRAO = 8765;

// `?camera=local` -> 8765; `?camera=local:8766` -> 8766; qualquer outra coisa -> null (painel desligado)
export function portaDaCamera(search) {
  const valor = new URLSearchParams(search).get('camera');
  if (valor === 'local') return PORTA_PADRAO;
  const m = /^local:(\d{1,5})$/u.exec(valor ?? '');
  const porta = m ? Number(m[1]) : 0;
  return porta >= 1 && porta <= 65535 ? porta : null;
}

// cor só com a resposta do POST (sem o evento do banco)
const corDaResposta = (u) => {
  if (u.autorizado) return 'ok';
  return u.cadastrada ? 'warn' : 'bad';
};

/**
 * @param {object|null} ultimo  `ultimo` do /status.json da demo (ou null antes da 1ª placa)
 * @param {object|null} eventoDoBanco  item do GET /eventos-alpr com o mesmo idEventoAlpr (ou null)
 * @returns {{ classe: string, titulo: string, placa: string, linhas: string[] }}
 *   classe: vazia | consultando | off | ok | warn | bad. Textos sem escape: quem monta o HTML escapa.
 */
export function montarProva(ultimo, eventoDoBanco = null) {
  if (!ultimo) {
    return { classe: 'vazia', titulo: '', placa: '', linhas: ['Mostre uma placa para a câmera.'] };
  }
  const placa = String(ultimo.placa ?? '');

  if (!ultimo.pronto) {
    return { classe: 'consultando', titulo: 'Consultando a API...', placa, linhas: [] };
  }
  if (ultimo.erro) {
    return { classe: 'off', titulo: 'A API não respondeu', placa, linhas: [ultimo.mensagem ?? ''].filter(Boolean) };
  }

  const id = Number.isInteger(ultimo.idEventoAlpr) ? ultimo.idEventoAlpr : null;

  if (id !== null && eventoDoBanco && eventoDoBanco.idEventoAlpr === id) {
    const ident = eventoDoBanco.identificacao ?? {};
    const [cor, , rotulo] = ESTILO[ident.situacao] ?? ['bad', '', ident.situacao ?? '—'];
    const quando = hora(eventoDoBanco.capturadoEm);
    return {
      classe: cor,
      titulo: ident.autorizado ? 'Autorizado' : rotulo,
      placa: String(eventoDoBanco.placa ?? placa),
      linhas: [
        ident.mensagem ?? ultimo.mensagem ?? '',
        `✓ API recebeu · evento #${id} gravado${quando ? ` às ${quando}` : ''}`,
      ].filter(Boolean),
    };
  }

  // Sem o evento do banco: mostra só a resposta do POST.
  return {
    classe: corDaResposta(ultimo),
    titulo: ultimo.titulo ?? '',
    placa,
    linhas: [
      ultimo.mensagem ?? '',
      id !== null ? `✓ API recebeu · evento #${id}` : 'API respondeu · id do evento não informado',
    ].filter(Boolean),
  };
}

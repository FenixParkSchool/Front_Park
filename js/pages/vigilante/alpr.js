//Arquivo: Front_Park/js/pages/vigilante/alpr.js
// Painel "Leituras da câmera": últimas placas lidas pelo microsserviço ALPR (GET /eventos-alpr)
// e o que o sistema sabe de cada uma (funcionário, visita com reserva, não cadastrada...).
import { api } from '../../services/auth.js';
import { escapeHtml } from '../../shared/utils.js';

// 10 s = 90 req/15 min. A API limita 300 req/15 min POR IP, e na rede do Senac todos
// (site, vigilante e a câmera) saem pelo mesmo IP: não consultar mais rápido que isso.
const REFRESH_MS = 10_000;
const LIMITE = 8;

// situação -> [classe de cor, ícone, rótulo curto]
const ESTILO = {
  FUNCIONARIO: ['ok', 'fa-id-badge', 'Funcionário'],
  VISITA_HOJE: ['ok', 'fa-user-check', 'Visita hoje'],
  RESERVA_HOJE: ['ok', 'fa-calendar-check', 'Reserva hoje'],
  FUNCIONARIO_INATIVO: ['warn', 'fa-user-slash', 'Funcionário inativo'],
  VISITANTE_SEM_RESERVA_HOJE: ['warn', 'fa-calendar-xmark', 'Sem reserva hoje'],
  NAO_CADASTRADO: ['bad', 'fa-circle-question', 'Não cadastrada'],
};

const vistos = new Set();
let primeira = true;
let timer = null;

const hora = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

function itemHtml(e) {
  const ident = e.identificacao ?? {};
  const [cor, icone, rotulo] = ESTILO[ident.situacao] ?? ['bad', 'fa-circle-question', ident.situacao ?? '—'];
  const novo = !primeira && !vistos.has(e.idEventoAlpr);
  return `<article class="notification-item alpr-item alpr-${cor}${novo ? ' alpr-novo' : ''}">
    <div class="notification-avatar"><i class="fa-solid ${icone}" aria-hidden="true"></i></div>
    <div class="notification-content">
      <div><b class="alpr-placa">${escapeHtml(e.placa)}</b> <span class="time">${escapeHtml(hora(e.capturadoEm))}</span></div>
      <p>${escapeHtml(ident.mensagem ?? '')}</p>
      <div>
        <span class="badge alpr-badge">${ident.autorizado ? 'Autorizado' : escapeHtml(rotulo)}</span>
        <small class="text-secondary">${escapeHtml(e.cameraId)}</small>
      </div>
    </div>
  </article>`;
}

async function carregar(context) {
  const lista = document.getElementById('listaAlpr');
  const badge = document.getElementById('badgeAlpr');
  if (!lista) return;
  try {
    // Um 401 aqui não derruba a sessão: a API antiga responde 401 ("chave de API") nesta rota,
    // e isso deslogava o vigilante. Sessão vencida de verdade é pega pelo refresh das vagas.
    const eventos = await api(`/eventos-alpr?limite=${LIMITE}`, { expireSessionOn401: false });
    lista.innerHTML = eventos.length
      ? eventos.map(itemHtml).join('')
      : '<p class="text-secondary mb-0">Nenhuma placa lida ainda.</p>';
    if (badge) badge.textContent = String(eventos.length);

    // aviso para a leitura nova (não no primeiro carregamento da tela)
    const novos = eventos.filter((e) => !vistos.has(e.idEventoAlpr));
    if (!primeira && novos.length) {
      const e = novos[0];
      context.showToast(`Câmera: ${e.placa} · ${e.identificacao?.mensagem ?? ''}`);
    }
    eventos.forEach((e) => vistos.add(e.idEventoAlpr));
    primeira = false;
  } catch (error) {
    // 401/403/404: API sem a rota para o vigilante (versão antiga) ou perfil sem acesso. Para de consultar.
    if ([401, 403, 404].includes(error.status)) {
      lista.innerHTML = '<p class="text-secondary mb-0">Leituras da câmera indisponíveis.</p>';
      window.clearInterval(timer);
      timer = null;
      return;
    }
    lista.innerHTML = `<p class="text-danger mb-0" role="alert">${escapeHtml(error.message || 'Não foi possível carregar as leituras.')}</p>`;
  }
}

export function initAlpr(context) {
  carregar(context);
  timer = window.setInterval(() => {
    if (!document.hidden) carregar(context); // aba escondida não gasta o limite de requisições
  }, REFRESH_MS);
}

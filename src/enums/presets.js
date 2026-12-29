// Presets de capabilities (Spec 26). Fonte única das combinações iniciais nomeadas.
//
// Um preset é uma CÓPIA de partida: aplicá-lo produz um mapa independente de
// capabilities. O nome do preset nunca é gravado no usuário nem nos claims, não
// autoriza nada e não é inferido de um mapa existente. A autorização continua
// sendo exclusivamente o mapa efetivo `usuarios/{uid}.capabilities` + `ids_setor`.
//
// Módulo puro (sem SDK, Vue ou alias), importável pelo frontend, pelos testes e
// pelo script operacional functions/criar-usuario.mjs.
//
// Regra: cada preset enumera EXPLICITAMENTE as capabilities ativadas. Não usar
// TODAS_CAPABILITIES como concessão automática: uma capability futura nasce
// desligada em todos os presets até ser aprovada e incluída aqui.
import { CAP, TODAS_CAPABILITIES } from './capabilities.js'

// Identificadores estáveis dos presets.
export const PRESET = {
  MASTER: 'master',
  ADMIN: 'admin',
  SUBADMIN: 'subadmin',
  USER: 'user',
  READONLY: 'readonly',
}

// Apresentação (rótulos). Separada das capabilities: não é usada para autorizar.
export const PRESETS = Object.freeze([
  Object.freeze({ id: PRESET.MASTER, rotulo: 'Master' }),
  Object.freeze({ id: PRESET.ADMIN, rotulo: 'Admin' }),
  Object.freeze({ id: PRESET.SUBADMIN, rotulo: 'Subadmin' }),
  Object.freeze({ id: PRESET.USER, rotulo: 'Usuário' }),
  Object.freeze({ id: PRESET.READONLY, rotulo: 'Visualizador' }),
])

// Matriz aprovada (Spec 26 §3): somente as capabilities ATIVADAS (S) de cada preset.
const CAPABILITIES_ATIVAS = Object.freeze({
  [PRESET.MASTER]: Object.freeze([
    CAP.BIBLIOTECA_LER_PUBLICOS,
    CAP.BIBLIOTECA_LER_PRIVADOS,
    CAP.BIBLIOTECA_GERENCIAR_SETOR,
    CAP.BIBLIOTECA_GERENCIAR_GLOBAL,
    CAP.SOLICITACOES_VER_PROPRIAS,
    CAP.SOLICITACOES_VER_SETOR,
    CAP.SOLICITACOES_AGIR_SETOR,
    CAP.USUARIOS_VER,
    CAP.USUARIOS_GERENCIAR,
  ]),
  [PRESET.ADMIN]: Object.freeze([
    CAP.BIBLIOTECA_LER_PUBLICOS,
    CAP.BIBLIOTECA_LER_PRIVADOS,
    CAP.BIBLIOTECA_GERENCIAR_SETOR,
    CAP.BIBLIOTECA_GERENCIAR_GLOBAL,
    CAP.SOLICITACOES_VER_PROPRIAS,
    CAP.SOLICITACOES_VER_SETOR,
    CAP.SOLICITACOES_AGIR_SETOR,
  ]),
  [PRESET.SUBADMIN]: Object.freeze([
    CAP.BIBLIOTECA_LER_PUBLICOS,
    CAP.BIBLIOTECA_LER_PRIVADOS,
    CAP.BIBLIOTECA_GERENCIAR_SETOR,
    CAP.SOLICITACOES_VER_PROPRIAS,
    CAP.SOLICITACOES_VER_SETOR,
    CAP.SOLICITACOES_AGIR_SETOR,
  ]),
  [PRESET.USER]: Object.freeze([
    CAP.BIBLIOTECA_LER_PUBLICOS,
    CAP.SOLICITACOES_CRIAR,
    CAP.SOLICITACOES_VER_PROPRIAS,
  ]),
  [PRESET.READONLY]: Object.freeze([CAP.BIBLIOTECA_LER_PUBLICOS, CAP.SOLICITACOES_VER_SETOR]),
})

// Erro de entrada inválida (preset ou chave desconhecidos, tipo inválido).
export class ErroPreset extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ErroPreset'
    this.code = code
  }
}

// Lista os identificadores conhecidos (nova lista a cada chamada).
export function listarIdsPreset() {
  return PRESETS.map((p) => p.id)
}

export function presetValido(id) {
  return typeof id === 'string' && Object.hasOwn(CAPABILITIES_ATIVAS, id)
}

// Lista as definições conhecidas como cópias independentes: { id, rotulo, capabilities }.
export function listarPresets() {
  return PRESETS.map((p) => ({ ...p, capabilities: capabilitiesDoPreset(p.id) }))
}

// Gera uma cópia independente e COMPLETA (as dez chaves oficiais, true/false) do
// preset. Preset desconhecido é rejeitado; nunca vira permissão.
export function capabilitiesDoPreset(id) {
  if (!presetValido(id)) {
    throw new ErroPreset('preset-desconhecido', `Preset desconhecido: ${String(id)}.`)
  }
  const ativas = CAPABILITIES_ATIVAS[id]
  const mapa = {}
  for (const cap of TODAS_CAPABILITIES) {
    mapa[cap] = ativas.includes(cap)
  }
  return mapa
}

// Valida e normaliza um mapa personalizado de capabilities efetivas. Aceita só
// chaves oficiais com valor booleano; chave desconhecida ou tipo inválido é
// rejeitado (nunca ignorado em silêncio). Chaves ausentes ficam false. Retorna
// uma cópia: a entrada não é modificada.
export function capabilitiesPersonalizadas(entrada) {
  if (entrada === null || typeof entrada !== 'object' || Array.isArray(entrada)) {
    throw new ErroPreset('capabilities-invalidas', 'O mapa de capabilities deve ser um objeto.')
  }
  for (const [chave, valor] of Object.entries(entrada)) {
    if (!TODAS_CAPABILITIES.includes(chave)) {
      throw new ErroPreset('capability-desconhecida', `Capability desconhecida: ${chave}.`)
    }
    if (typeof valor !== 'boolean') {
      throw new ErroPreset('capability-tipo-invalido', `Valor inválido para ${chave}.`)
    }
  }
  const mapa = {}
  for (const cap of TODAS_CAPABILITIES) {
    mapa[cap] = entrada[cap] === true
  }
  return mapa
}

// Regras do setor ativo (Spec 26 §5.1). Módulo puro (sem Vue/SDK), testável no host.
//
// O setor ativo é contexto operacional, não autorização: trocar de setor não
// concede leitura nem escrita (continuam valendo Rules, capabilities e escopo).
// A alternância depende SOMENTE de haver mais de um setor vinculado válido,
// independentemente de cargo, preset ou capabilities.

// Vínculos válidos: strings não vazias, sem repetição, na ordem original.
export function setoresVinculados(idsSetor) {
  if (!Array.isArray(idsSetor)) {
    return []
  }
  return [...new Set(idsSetor.filter((id) => typeof id === 'string' && id.length > 0))]
}

// Há alternância apenas com mais de um setor vinculado.
export function podeAlternarSetor(idsSetor) {
  return setoresVinculados(idsSetor).length > 1
}

// Uma escolha nunca pode sair dos vínculos do usuário.
export function setorEstaVinculado(idsSetor, idSetor) {
  return typeof idSetor === 'string' && setoresVinculados(idsSetor).includes(idSetor)
}

// Resolve o setor ativo inicial: o valor persistido somente se ainda vinculado;
// caso contrário o primeiro setor válido. Sem vínculo válido, null.
// Com um único setor, ele é sempre o ativo (o persistido não interfere).
export function resolverSetorAtivo(idsSetor, persistido) {
  const setores = setoresVinculados(idsSetor)
  if (setores.length === 0) {
    return null
  }
  if (setores.length > 1 && setorEstaVinculado(setores, persistido)) {
    return persistido
  }
  return setores[0]
}

// Decide a troca de setor. Retorna { ok, setor }: recusa (ok=false) sem alterar o
// estado quando o setor não está entre os vínculos. Com um único setor, escolher
// esse setor é um no-op aceito; não há alternância a oferecer (ver podeAlternarSetor).
export function decidirTrocaSetor(idsSetor, idSetor) {
  if (!setorEstaVinculado(idsSetor, idSetor)) {
    return { ok: false, setor: null }
  }
  return { ok: true, setor: idSetor }
}

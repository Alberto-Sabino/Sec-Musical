import { temCapability } from '../enums/capabilities.js'

function atendeCapabilityUnica(capabilities, capability) {
  return !capability || temCapability(capabilities, capability)
}

function atendeAlgumaCapability(capabilities, listaDeCapabilities) {
  if (listaDeCapabilities === undefined || listaDeCapabilities === null) {
    return true
  }

  if (!Array.isArray(listaDeCapabilities)) {
    return false
  }

  return listaDeCapabilities.some((capability) => temCapability(capabilities, capability))
}

export function rotaPermitida(capabilities, meta) {
  return (
    atendeCapabilityUnica(capabilities, meta?.requerCapability) &&
    atendeAlgumaCapability(capabilities, meta?.requerAlgumaCapability)
  )
}

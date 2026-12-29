import { PRESET, capabilitiesDoPreset } from '../../src/enums/presets.js'

export function presetsParaTeste() {
  return Object.values(PRESET).map((preset) => capabilitiesDoPreset(preset))
}

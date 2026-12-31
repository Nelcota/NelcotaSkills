import type { CommonFailure, Device, DeviceRequest } from '#shared/backend'

/** Why the command did not end in a connected computer. */
export type ConnectProblem = CommonFailure | 'denied' | 'no-assistant' | 'slow'

export type ConnectStep =
  | { name: 'command' }
  | { name: 'authorize'; request: DeviceRequest }
  | { name: 'connected'; device: Device }

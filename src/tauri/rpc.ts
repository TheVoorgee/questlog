// Format pesan antara jendela (main/widget) dan core.
export interface RpcRequest {
  id: string
  from: string
  method: string
  args: unknown[]
}

export type RpcReply = { id: string; to: string; ok: true; result: unknown } | { id: string; to: string; ok: false; error: string }

export type Analysis = {
  status: 'identified' | 'uncertain' | 'not_sky' | 'blurry' | 'clear' | 'contrail'
  name?: string
  alternatives: string[]
  message: string
  // A light-hearted remark for photos that do not show the sky.
  quip?: string
  mode: 'local' | 'demo' | 'roboflow'
}

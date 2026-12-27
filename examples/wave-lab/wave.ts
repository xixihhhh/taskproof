// A deliberately small, independent mono PCM editor and byte-level WAV reader.
export function encode(samples: Int16Array, rate: number) {
  const bytes = new Uint8Array(44 + samples.length*2)
  const view = new DataView(bytes.buffer)
  for (const [offset, value] of [[0,'RIFF'], [8,'WAVEfmt '], [36,'data']] as const)
    bytes.set(new TextEncoder().encode(value), offset)
  for (const [offset,value] of [[4,bytes.length-8],[16,16],[24,rate],[28,rate*2],[40,bytes.length-44]] as const)
    view.setUint32(offset, value, true)
  for (const [offset,value] of [[20,1],[22,1],[32,2],[34,16]] as const)
    view.setUint16(offset,value,true)
  samples.forEach((sample,i)=>view.setInt16(44+i*2, sample, true))
  return bytes
}
export function inspect(bytes: Uint8Array) {
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const text = (i:number,n:number)=>new TextDecoder().decode(bytes.subarray(i,i+n))
  if (bytes.length<44 || bytes.length%2 || text(0,4)!=='RIFF' || text(8,8)!=='WAVEfmt ' ||
    text(36,4)!=='data' || v.getUint32(4,true)!==bytes.length-8 || v.getUint32(40,true)!==bytes.length-44 ||
    v.getUint16(20,true)!==1 || v.getUint16(22,true)!==1 || v.getUint16(34,true)!==16)
    throw new Error('Expected mono 16-bit PCM')
  let peak=0
  for (let i=44; i<bytes.length; i+=2) peak=Math.max(peak,Math.abs(v.getInt16(i,true)))
  return { frames: (bytes.length-44)/2, sample_rate: v.getUint32(24,true), peak }
}
export class WaveLab {
  readonly rate: number
  readonly source: Int16Array
  readonly original: Int16Array
  from=0
  to: number
  muted=false
  constructor(rate:number,frames:number) {
    if (!Number.isSafeInteger(rate) || rate<1000 || rate>96000 || !Number.isSafeInteger(frames) || frames<1 || frames>32000)
      throw new Error('Invalid clip size or rate')
    this.rate=rate
    // Deterministic calibration pulses, no external media or decoder.
    this.source=Int16Array.from({length:frames},(_,i)=>i%500===0 ? 12000 : i%500===1 ? -12000 : 0)
    this.original=this.source.slice()
    this.to=frames
  }
  trim(from:number,to:number) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from<0 || from>=to || to>this.source.length)
      throw new Error('Invalid frame selection')
    this.from=from
    this.to=to
  }
  render() {
    const copy=this.source.slice(this.from,this.to)
    if (this.muted) copy.fill(0)
    return encode(copy,this.rate)
  }
}

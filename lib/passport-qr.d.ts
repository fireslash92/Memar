export default class QRCode {
  constructor(typeNumber: number, errorCorrection: number);
  addData(value: string): void;
  make(): void;
  modules: boolean[][];
}

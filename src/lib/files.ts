import { randomInt } from "node:crypto";

/** Abaixo disso o id é sequencial (arquivos antigos); a partir daqui é sorteado e não dá para adivinhar. */
export const RANDOM_ID_MIN = 2 ** 32;
export const randomFileId = () => RANDOM_ID_MIN + randomInt(2 ** 48 - RANDOM_ID_MIN);

import e from "./viabilidade.module.css";

/** Classes dos selos de veredito (arquivo neutro: usado tanto na tela do estudo quanto na lista do servidor). */
export const CLASSE_SELO = { good: e.seloGood, warn: e.seloWarn, bad: e.seloBad } as const;

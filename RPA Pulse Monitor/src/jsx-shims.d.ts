declare module "*.jsx" {
  const C: any;
  export default C;
}
declare module "../engine/StateEngine.js" {
  export const StateEngine: any;
  export const FUZZY_FIELDS_LIST: string[];
  export const CATEGORICAL_FIELDS_LIST: string[];
}

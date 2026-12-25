// The only place where the translation tools ask which records are allowed. The decisions are in ../translation-sources.json.
import {canPrepareTranslation,canTranslate} from '../legal.mjs';
/** May be published. */
export {canTranslate};
/** May be translated. Includes the sources and records whose publication is on hold. */
export const canPrepare=canPrepareTranslation;

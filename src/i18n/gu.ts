/**
 * Gujarati translations. Keys are the English text exactly as written in the code;
 * anything missing falls back to English. Run `npx tsx scripts/i18n-check.ts` to find gaps.
 */
import common from "./gu/common";
import member from "./gu/member";
import messages from "./gu/messages";
import outlet from "./gu/outlet";
import pub from "./gu/public";

const dict: Record<string, string> = { ...messages, ...outlet, ...member, ...pub, ...common };

export default dict;

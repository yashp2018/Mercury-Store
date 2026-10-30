/**
 * Hindi translations. Keys are the English text exactly as written in the code;
 * anything missing falls back to English. Run `npx tsx scripts/i18n-check.ts` to find gaps.
 */
import common from "./hi/common";
import member from "./hi/member";
import messages from "./hi/messages";
import outlet from "./hi/outlet";
import pub from "./hi/public";

const dict: Record<string, string> = { ...messages, ...outlet, ...member, ...pub, ...common };

export default dict;

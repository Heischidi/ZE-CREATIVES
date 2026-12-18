const EMAIL_STANDARD_RE = /[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i;
const EMAIL_OBFUSCATED_RE =
  /\b[a-z0-9._%+\-]+\s*(?:@|\[at\]|\(at\)|\bat\b)\s*[a-z0-9.\-]+\s*(?:\.|\[dot\]|\(dot\)|\bdot\b)\s*(?:com|net|org|ng|co|io|uk|edu|gov|info|biz|me)\b/i;
const EMAIL_PROVIDER_RE =
  /\b(?:gmail|yahoo|outlook|hotmail|icloud|protonmail)\s*(?:\.|dot)\s*com\b/i;

const OFF_PLATFORM_LINK_RE =
  /(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me)\/[^\s]*/i;
const OFF_PLATFORM_PROMPT_RE =
  /\b(?:whatsapp|telegram|instagram|ig|snapchat)\b.{0,24}(?:@[a-z0-9_.]{2,}|\+?\d[\d\s\-().]{6,})/i;

const CURRENCY_AMOUNT_RE =
  /(?:₦|\$|£|€|\bNGN\b|\bUSD\b|\bGBP\b|\bEUR\b|\bN)\s*\d[\d,]*(?:\.\d+)?/gi;
const TRAILING_CURRENCY_AMOUNT_RE =
  /\b\d[\d,]*(?:\.\d+)?\s*(?:naira|ngn|usd|dollars?|pounds?|gbp|euros?|eur|k)\b/gi;
const COMMA_NUMBER_RE = /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g;
const ISO_DATE_RE = /\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b/g;

const NG_PHONE_RE =
  /(?:(?:\+|00)?234[\s.\-()]*(?:\(0\)[\s.\-]*)?|0)(?:70|80|81|90|91)\d[\s.\-()]*\d{3,4}[\s.\-()]*\d{3,4}\b/;
const INTL_PHONE_RE =
  /(?:\+|00)\d{1,3}[\s.\-()]*(?:\(\d+\)[\s.\-()]*)?(?:\d[\s.\-()]*){7,13}\b/;
const GROUPED_PHONE_RE = /\b\d{3,4}[\s.\-]+\d{3,4}[\s.\-]+\d{3,4}\b/;
const RAW_LONG_DIGITS_RE = /\b\d{10,15}\b/;
const WORD_PHONE_RE =
  /\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)(?:[\s,\-]+(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)){6,}\b/i;

/**
 * Returns a blocking error message if the text contains phone numbers, email addresses,
 * or off-platform contact links (WhatsApp/Telegram). Otherwise returns null.
 */
export function detectContactInfoViolation(text?: string | null): string | null {
  if (!text || !text.trim()) return null;
  const content = text.trim();

  if (
    EMAIL_STANDARD_RE.test(content) ||
    EMAIL_OBFUSCATED_RE.test(content) ||
    EMAIL_PROVIDER_RE.test(content)
  ) {
    return "Sharing email addresses is not allowed in Zë messages. Please keep all communication on the platform.";
  }

  if (OFF_PLATFORM_LINK_RE.test(content) || OFF_PLATFORM_PROMPT_RE.test(content)) {
    return "Sharing WhatsApp, Telegram, or off-platform contact links is not allowed in Zë messages. Please keep all communication on the platform.";
  }

  const scrubbed = content
    .replace(CURRENCY_AMOUNT_RE, " ")
    .replace(TRAILING_CURRENCY_AMOUNT_RE, " ")
    .replace(COMMA_NUMBER_RE, " ")
    .replace(ISO_DATE_RE, " ");

  if (
    NG_PHONE_RE.test(scrubbed) ||
    INTL_PHONE_RE.test(scrubbed) ||
    GROUPED_PHONE_RE.test(scrubbed) ||
    RAW_LONG_DIGITS_RE.test(scrubbed) ||
    WORD_PHONE_RE.test(scrubbed)
  ) {
    return "Sharing phone numbers is not allowed in Zë messages. Please keep all communication on the platform.";
  }

  return null;
}

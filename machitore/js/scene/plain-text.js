// {漢字|かな} の書き方から、ふりがなを除いた文を作る
export const plainText = (text) => String(text).replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1');

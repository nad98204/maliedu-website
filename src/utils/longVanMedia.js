export const LONG_VAN_MEDIA_ORIGIN = 'https://s3-hn1-r1.longvan.net';

const legacyMediaOrigin = /^(?:https?:)?\/\/s3-hn1-api\.longvan\.vn(?=\/video-khoa-hoc\/)/i;

// Existing lessons store public object URLs from the previous S3 hostname.
export const resolveLongVanMediaUrl = (url) => {
  if (!url || !legacyMediaOrigin.test(url) || /[?&](?:X-Amz-Signature|Signature)=/i.test(url)) {
    return url;
  }

  return url.replace(legacyMediaOrigin, LONG_VAN_MEDIA_ORIGIN);
};

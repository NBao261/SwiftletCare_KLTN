import { useCallback, useState, type RefObject } from 'react';
import { isAxiosError } from 'axios';

import { streamApi } from '@/apis/shared/stream.api';
import { useWhepStream } from '@/hooks/shared/useWhepStream';

// Link khách của người hướng dẫn: cùng player với người đăng nhập; 404 = mã sai hoặc camera đã gỡ, không phải lỗi mạng
export function useGuestLive(videoRef: RefObject<HTMLVideoElement>, code: string | undefined) {
  const [isInvalidLink, setIsInvalidLink] = useState(false);
  const requestToken = useCallback(async (guestCode: string) => {
    setIsInvalidLink(false);
    try {
      return await streamApi.guestToken(guestCode);
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) setIsInvalidLink(true);
      throw error;
    }
  }, []);
  return { ...useWhepStream(videoRef, code, requestToken), isInvalidLink };
}

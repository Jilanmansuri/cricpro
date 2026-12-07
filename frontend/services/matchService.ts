import api from './api';

export const uploadScorecard = async (
  uris: string | string[],
  onStatusUpdate?: (status: string) => void
): Promise<any> => {
  const uriList = Array.isArray(uris) ? uris : [uris];
  const formData = new FormData();

  uriList.forEach((uri, idx) => {
    const filename = uri.split('/').pop() || `scorecard_${idx}.jpg`;
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `image/${match[1]}` : `image/jpeg`;

    formData.append('scorecard', {
      uri,
      name: filename,
      type,
    } as any);
  });

  // Retry at most once ONLY when network dropped before reaching the server (avoid duplicate Gemini scans on server timeout)
  const maxAttempts = 2;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1) {
        onStatusUpdate?.(`Reconnecting to server (${attempt}/${maxAttempts})...`);
      }

      const res = await api.post('/matches/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 120000, // 2 minutes for Render cold start + Gemini Vision AI processing
      });
      return res.data;
    } catch (err: any) {
      lastError = err;
      const isPureNetworkDrop =
        !err.response && (err.code === 'ERR_NETWORK' || err.message === 'Network Error');

      if (isPureNetworkDrop && attempt < maxAttempts) {
        onStatusUpdate?.('Network interrupted, retrying upload once...');
        await new Promise((resolve) => setTimeout(resolve, 2500));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
};

export const checkDuplicateMatch = async (payload: {
  date: string;
  teamAName: string;
  teamBName: string;
}): Promise<any> => {
  const res = await api.post('/matches/check-duplicate', payload);
  return res.data;
};

export const saveMatch = async (payload: any): Promise<any> => {
  const res = await api.post('/matches/save', payload);
  return res.data;
};

export const getMatches = async (page = 1, limit = 10): Promise<any> => {
  const res = await api.get(`/matches?page=${page}&limit=${limit}`);
  return res.data;
};

export const getMatchById = async (id: string): Promise<any> => {
  const res = await api.get(`/matches/${id}`);
  return res.data;
};

export const exportScorecard = async (
  id: string,
  format: 'csv' | 'html' | 'pdf' = 'csv',
  base64 = true
): Promise<any> => {
  const res = await api.get(`/matches/${id}/export?format=${format}&base64=${base64}`);
  return res.data;
};

export const bulkExportMatches = async (
  matchIds: string[],
  format: 'pdf' | 'html' | 'csv' = 'pdf',
  base64 = true
): Promise<any> => {
  const res = await api.post('/matches/bulk-export', {
    matchIds,
    format,
    base64,
  });
  return res.data;
};

// Ký hiệu cho thông số chưa có dữ liệu (FE_Design 6.1): không hiện số 0 thay cho số chưa đo, chưa tính được
export const NO_VALUE = '_';

// Số chim do camera đếm tự động nên không đúng tuyệt đối: hiện kèm dấu ≈
export const approx = (text: string): string => (text === NO_VALUE ? text : `≈ ${text}`);

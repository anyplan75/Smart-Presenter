// 라이선스 확인 자리
// 지금은 로컬 사용을 허용합니다. 나중에 구독·기기 등록을 이 함수에 연결합니다.

export function checkLicense(): { ok: boolean; reason: string } {
  return { ok: true, reason: 'local' };
}

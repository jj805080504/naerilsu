export const UI_MESSAGES = {
  empty: (weekStart: string) =>
    `이번 주 AI 답변에는 이 차가 없었어요. 마지막 등장: ${weekStart}`,
  slow: "새 답변을 확인하는 중이에요. 문은 지금 열어볼 수 있어요.",
  error: (weekStart: string) =>
    `새 주차를 불러오지 못했어요. ${weekStart} 자료로 보여드려요.`,
  sensorDenied: "괜찮아요. 손가락으로 문을 당겨보세요.",
  sensorActive: "폰을 바닥에 평평하게 두고 문처럼 좌우로 돌려보세요.",
  savedBayConfirm: (bayCm: number, neighborName: string) =>
    `우리 집 주차칸(${bayCm}cm · 옆 차 ${neighborName})을 저장했어요. 다음 주 새 추천 차가 들어오면 바로 대어볼 수 있어요.`,
} as const;

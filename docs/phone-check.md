# Phone Interaction, Sensor & Failure-State Checklist (`docs/phone-check.md`)

## 1. Interactive Input & Live Output Verification
- Default (`230cm`, `테슬라 Model Y`, 옆 차 `쏘렌토`, `바구니 카시트`): auto-opens at `0.5s`, contacts neighbor at **`39cm` (`약 20°`)**, shows `39cm에서 쿵 · 5cm 모자라요`.
- Changing bay width `230 → 250cm`: gap visibly widens to **`59cm` (`약 32°`)**, verdict switches to green `59cm 여유 · 문콕 전에 여유 있게 내려요`.
- Pushing neighbor `+10cm` (drag on neighbor car or chip): gap narrows to **`29cm` (`약 15°`)**, verdict updates to `29cm에서 쿵 · 15cm 모자라요`.
- Switching to `기아 레이 EV` (carseat rear row): rear door slides backward along rail (`슬라이딩 도어 · 문콕 없이 55cm`) with explicit note `조수석 쪽(우측) 슬라이딩 도어 기준 · 운전석 쪽 뒷문은 일반 스윙 도어`.
- Switching to `기아 카니발` (`230cm`, `쏘렌토` 옆): dual sliding doors show no swing collision, yet explicitly flags `문은 안 닿지만 통로가 35cm뿐` because `35.3cm < 44cm`.
- Custom URL sync (`?bay=&car=&next=&exit=&shift=`) + `localStorage` saved bay (`우리 집 칸 저장`) + `/note` PNG download / Web Share / Print all verified with `0` console errors.

## 2. Phone Sensor Mode (`[폰을 문처럼 돌려보기]`)
- Uses `DeviceOrientationEvent` (`requestPermission()` on iOS 13+ on explicit tap; baseline `alpha` calibration when laid flat).
- On desktop or denied permission, degrades gracefully without alerts and displays `UI_MESSAGES.sensorDenied`: `"괜찮아요. 손가락으로 문을 당겨보세요."`

## 3. Verifiable Failure / Empty / Slow UI Copy (`src/lib/messages.ts`)
- `/?state=empty`: `"이번 주 AI 답변에는 이 차가 없었어요. 마지막 등장: 2026-12-20"`
- `/?state=slow`: `"새 답변을 확인하는 중이에요. 문은 지금 열어볼 수 있어요."`
- `/?state=error`: `"새 주차를 불러오지 못했어요. 2026-12-20 자료로 보여드려요."`
- Sensor denied/unavailable: `"괜찮아요. 손가락으로 문을 당겨보세요."`

# 서비스 봇 기록 연동

웹사이트는 `service_records` 테이블을 통해 중개 외 6개 서비스의 완료 기록을 조회합니다.

## 준비

1. Supabase SQL Editor에서 `supabase/migrations/202612020001_service_records.sql` 내용을 실행합니다.
2. Vercel 환경 변수에 `SERVICE_BOT_INGEST_SECRET`을 등록합니다.
3. 디스코드 봇에도 같은 비밀값을 환경 변수로 등록합니다. 비밀값을 코드나 채팅에 직접 적지 마세요.

## 봇에서 기록 전송

완료 가격이 확정된 시점에 다음 요청을 보냅니다.

- Method: `POST`
- URL: `https://jungwoo-escrow.vercel.app/api/service-records`
- Header: `Authorization: Bearer <SERVICE_BOT_INGEST_SECRET>`
- Header: `Content-Type: application/json`

예시 본문:

```json
{
  "source_ticket_id": "discord-ticket-channel-id",
  "service": "대판",
  "subtype": "일반",
  "discord_user_id": "문의자_DISCORD_ID",
  "admin_discord_id": "담당자_DISCORD_ID",
  "price_won": 7000,
  "status": "completed",
  "details": {
    "price_setting_at_completion": "0.7"
  }
}
```

지원 서비스: `시측`, `대판`, `대필`, `댈현`, `커미션`, `카톡`.

가격은 봇이 최종 확정한 금액을 원 단위 정수로 전송합니다. 따라서 대판/카톡은 설정 변경 후 새로 완료된 거래부터 변경된 가격을 보내고, 기존 거래는 저장된 `price_won`을 유지합니다. 대필은 관리자가 입력한 최종 가격을 원 단위로 변환해 보내야 합니다. 댈현은 500원을 전송합니다.

`source_ticket_id`는 재전송 시 중복 기록을 막는 고유 키입니다. 완료되지 않은 문의는 보내지 않습니다. 취소 처리 시 `status: "cancelled"`로 보내면 집계에서 제외됩니다.

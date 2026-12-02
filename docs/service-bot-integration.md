# 서비스 봇 기록 연동

웹사이트는 `service_records` 테이블을 통해 중개 외 6개 서비스의 완료 기록을 조회합니다.

## 준비

1. Supabase SQL Editor에서 `supabase/migrations/202612020001_service_records.sql` 내용을 실행합니다.
2. Vercel 환경 변수에 봇별 비밀값을 등록합니다.
   - 기존 중개봇: `SERVICE_BOT_INGEST_SECRET`
   - 대필/대판/댈현/시측 등 서비스 봇: `SERVICE_BOT_INGEST_SECRET_2`
3. 각 Discord 봇에는 자기 환경 변수에 해당하는 비밀값을 설정합니다. 두 봇의 키는 서로 달라도 되며, 기존 중개봇 키를 교체할 필요가 없습니다. 비밀값을 코드 저장소나 채팅에 직접 올리지 마세요.
4. 환경 변수를 추가하거나 변경했다면 Vercel Production 배포를 새로 실행해야 합니다.

## 봇에서 기록 전송

완료 가격이 확정된 시점에 다음 요청을 보냅니다.

- Method: `POST`
- URL: `https://jungwoo-escrow.vercel.app/api/service-records`
- Header: `Authorization: Bearer <해당 봇에 지정한 비밀값>`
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

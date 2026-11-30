# 중개 기록 조회 웹사이트 (초기 버전)

Next.js + Supabase Auth + Supabase DB. Supabase `service_role` 키는 서버 API에서만 사용하며 브라우저에 전달하지 않습니다.

## 1) 설치 및 실행

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local`에 아래 값을 설정합니다.
- `NEXT_PUBLIC_SUPABASE_URL`: Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase publishable/anon key
- `SUPABASE_SERVICE_ROLE_KEY`: 서버 전용 service_role/secret key (절대 NEXT_PUBLIC_ 접두사를 붙이지 말 것)
- `ADMIN_EMAILS`: 허용할 관리자 이메일 목록(쉼표 구분)

## 2) 관리자 계정

Supabase Dashboard > Authentication > Users에서 관리자 계정을 초대/생성합니다. 그리고 해당 이메일을 `ADMIN_EMAILS`에 등록합니다. 회원가입 화면은 제공하지 않습니다.

## 3) 현재 연결 가정

조회 API는 `escrow_tickets.transaction_id` 또는 `escrow_tickets.ticket_data.transaction_id`에서 기존 중개번호를 찾고, `escrow_messages.transaction_id`로 채팅을 불러옵니다.

**중요:** 기존 봇의 실제 저장 컬럼/JSON 키와 다르면 API의 검색 조건을 실제 구조에 맞춰야 합니다. 중개번호를 새로 만들거나 변경하지 않습니다. 채팅 테이블에 `transaction_id`가 저장되어 있지 않으면 `channel_id` 등을 통해 ticket과 연결하는 쿼리로 조정해야 합니다.

## 4) 배포

GitHub 저장소에 올린 뒤 Vercel에서 Import Project 합니다. Vercel Project Settings > Environment Variables에 `.env.local`과 동일한 변수들을 등록하고 Deploy 합니다. `SUPABASE_SERVICE_ROLE_KEY`는 서버 환경변수로만 둡니다.

## 보안
- service_role 키를 브라우저 코드, GitHub, 채팅에 절대 넣지 않습니다.
- `ADMIN_EMAILS`에 등록된 계정만 조회 API에 접근할 수 있습니다.
- 실제 운영 전에 관리자 이메일, RLS, 비밀번호 정책, 감사 로그, 백업을 확인하세요.

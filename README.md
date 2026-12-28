# Smart Presenter

예배와 공연 현장에서 자막과 배경 영상·사진을 여러 화면으로 보내는 프로그램입니다.
인터넷 없이도 이 컴퓨터 안에서 동작합니다.

## 켜는 법

```bash
cd ~/Dev/"Smart Presenter"
npm install
npm run dev
```

터미널에 운영자 화면과 출력 주소 3개가 나옵니다.

- 운영자: `http://<이 컴퓨터 IP>:8787/`
- 현장: `http://<이 컴퓨터 IP>:8787/out/main`
- 방송: `http://<이 컴퓨터 IP>:8787/out/broadcast`
- 프롬프터: `http://<이 컴퓨터 IP>:8787/out/prompter`

방송 화면을 초록·파랑 배경으로 바꾸려면 주소 뒤에 `?chroma=green` 또는 `?chroma=blue`를 붙입니다.

송출 모드의 `외부 연동`에서 OSC·MIDI를 켭니다. OSC로 다음 장을 시험하려면 서버가 켜진 뒤 `npm run test:osc -w server`를 실행합니다.

송출 모드의 `AI 설정`에서 텍스트 시뮬레이션에 `요한복음 삼장 십육절 보겠습니다`를 넣으면 추천 대기 카드가 뜹니다. 실제 화면은 `Shift+Enter` 또는 `즉시 송출`을 누를 때만 바뀝니다.

## 자료 넣는 곳

- `data/media/`: 배경 영상(MP4)과 사진(JPG, PNG)
- `data/bibles/`: 성경 JSON. 처음 켜면 시험용 `sample.json`이 생깁니다.
- `data/cuesheets/`: 저장한 순서표

자세한 구조는 [전체구조안내서.md](전체구조안내서.md)를 보세요.

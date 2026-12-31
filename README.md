# 찰칵 배틀

폰 카메라로 친구를 조준해 쏘는 1:1 웹 게임. 설치 없이 브라우저에서 열린다.

- 몸 10점, 머리 25점, 체력 100. 체력이 0이 되면 5초 쓰러지고 상대가 50점을 더 받는다.
- 한 판 1, 3, 5분. 세로와 가로 화면 모두 된다. 12발 쏘면 자동 장전.
- 카메라 영상은 폰 안에서만 처리하고 어디로도 보내지 않는다. 이름과 점수만 암호화해서 주고받는다.

**게임 열기:** https://eunyoungservice-hub.github.io/camera-shooting-game/

## 실행

빌드 과정이 없는 정적 사이트다. 카메라 때문에 HTTPS(또는 localhost)에서만 동작한다.

    npx http-server . -p 8080

`?broker=ws://127.0.0.1:9001`을 붙이면 로컬 MQTT 서버(WebSocket)를 쓴다.

## 구조

| 파일 | 역할 |
|---|---|
| `js/match.js` | 규칙 (체력, 탄창, 점수) |
| `js/detector.js` | 사람 인식과 명중 부위 판정 |
| `js/net.js` | 두 폰 연결과 재접속 (MQTT) |
| `js/main.js` | 화면 흐름 |
| `js/sound.js`, `js/gunshot.js` | 효과음 (총성과 장전음 합성) |
| `js/rank.js` | 이 기기에 저장되는 랭킹 |

## 한계

- 조준점에 걸린 사람이 누구인지는 구분하지 않는다. 지나가는 사람도 맞는다.
- 두 폰은 무료 공개 MQTT 서버(EMQX, HiveMQ)로 이어진다. 둘 다 멈추면 대전이 안 된다.
- 아이폰 브라우저는 진동을 지원하지 않아 화면 번쩍임과 소리로 대신한다.

`vendor/`: MQTT.js (MIT), qrcode-generator (MIT), MediaPipe Tasks Vision (Apache-2.0), EfficientDet-Lite0 (Apache-2.0)

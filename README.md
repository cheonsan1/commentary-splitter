# 주석나누미 · Commentary Splitter

브라우저에서 주석 PDF를 장별·누적·선택 범위로 나누는 설치형 웹앱(PWA)입니다.

## 사용

GitHub Pages 주소에서 PDF를 선택하고 인식된 단락과 페이지를 확인한 후 저장하세요. 한국어/영어 UI, PDF 미리보기, 한영 OCR, ZIP 다운로드, 오프라인 사용을 지원합니다.

## 개인정보와 비용

- PDF와 OCR은 사용자 기기에서 처리하며 서버에 업로드하지 않습니다.
- GPT/OpenAI API 키나 AI 토큰이 필요하지 않습니다.
- 필요한 라이브러리, 글꼴, OCR 모델을 함께 포함하여 원래 GPT 호스팅에 의존하지 않습니다.
- GitHub Pages 공개 저장소 무료 제공 범위에서 운영합니다. GitHub 서비스 정책과 사용량 제한은 적용됩니다.
- 원본 주석 PDF는 포함하지 않습니다. 예제 PDF만 포함합니다. 원자료의 저작권과 이용 조건을 지켜 주세요.

## 구조

`index.html`, `ui.js`, `engine.js`, `pwa.js`, `sw.js`, `style.css`, `manifest.webmanifest`와 `vendor/`, `fonts/`, `icons/`로 이루어진 정적 웹앱입니다. 빌드나 서버 프로그램 없이 실행됩니다. HTTPS 또는 localhost가 필요합니다.

## 보존 및 라이선스

2026-12-21에 기존 ChatGPT Sites 배포본에서 이전했습니다. 원래 호스팅에서 주입한 Cloudflare 전용 스크립트는 제거했습니다. 제3자 라이브러리·모델·글꼴의 라이선스 고지는 `vendor/`와 `fonts/`에 포함되어 있습니다. 앱 자체에 별도 오픈소스 라이선스를 새로 부여하지는 않았습니다. 저장소 외에도 ZIP 사본을 별도 보관하는 것을 권장합니다.

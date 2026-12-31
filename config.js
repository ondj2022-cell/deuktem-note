/* ============================================================================
 * 득템노트 (Deuktem Note) — 사이트 설정 파일
 * ----------------------------------------------------------------------------
 * 이 파일의 값만 채우면 Google AdSense · 쿠팡 파트너스 · GA4 · 문의 이메일이
 * 즉시 켜집니다. 비워 두면 해당 기능은 꺼진 상태로 안전한 안내만 표시됩니다.
 *
 * ★ 수정 후에는 새로고침(Ctrl+Shift+R)으로 확인하세요.
 * ========================================================================== */
window.DEUKTEM_CONFIG = {
  /* ── 사이트 기본 정보 ─────────────────────────────────────────────── */
  SITE_NAME: "득템노트",
  // 배포 후 실제 주소로 바꾸세요. (canonical · OG · 공유 링크에 사용)
  SITE_URL: "https://ondj2022-cell.github.io/deuktem-note",

  /* ── Google AdSense ───────────────────────────────────────────────── */
  // 예: "ca-pub-1234567890123456"  (비우면 '광고 영역' 안내만 표시)
  ADSENSE_CLIENT_ID: "",
  // 애드센스 → 광고 단위 만들기에서 발급받은 슬롯 ID
  ADSENSE_SLOTS: {
    TOP_BANNER: "", // 히어로 아래 상단 배너
    INFEED: "",     // 이벤트 카드 사이 인피드 광고 (8개마다 1개)
    MODAL: "",      // 상세 모달 안 광고
    BOTTOM: ""      // 목록 하단 광고
  },

  /* ── 쿠팡 파트너스 ────────────────────────────────────────────────── */
  // true + COUPANG_PARTNERS_TAG 를 채우면 상세 모달 아래 추천 카드가 켜집니다.
  // 확인된 제휴 링크(AFFILIATE_URL_MAP 또는 productKey 딥링크)에만 sponsored 가 붙습니다.
  COUPANG_PARTNERS_ENABLED: true,
  // 쿠팡 파트너스 → 내 정보 → 계정관리 추적 코드(lptag). 예: "AF1234567"
  COUPANG_PARTNERS_TAG: "AF9746612",
  COUPANG_DISCLOSURE_TEXT:
    "이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.",
  // productKey 가 있을 때 만들어지는 공식 딥링크 형식
  COUPANG_DEEPLINK_TEMPLATE:
    "https://link.coupang.com/re/AFFSDP?lptag={tag}&pageKey={productKey}",
  // 상품 id 별로 직접 발급받은 제휴 링크를 1:1 매핑합니다. (가장 우선 적용)
  AFFILIATE_URL_MAP: {},
  // 상품이 없을 때 쓰는 쿠팡 일반 검색 URL (제휴 링크 아님 — sponsored 미적용)
  COUPANG_SEARCH_TEMPLATE: "https://www.coupang.com/np/search?q={query}&channel=user",
  // 응모 준비 맥락에서 자연스러운 추천 카드. COUPANG_PARTNERS_ENABLED=true 일 때만
  // 상세 모달에 '광고' 박스로 노출됩니다.
  AFFILIATE_ITEMS: [
    {
      id: "drip-coffee",
      title: "드립백·원두 홈카페 세트",
      desc: "커피 기프티콘을 기다리는 동안 집에서 즐기기 좋은 드립백·원두.",
      emoji: "☕",
      query: "드립백 커피",
      productKey: null
    },
    {
      id: "desk-planner",
      title: "응모 기록용 플래너·노트",
      desc: "발표일과 응모 내역을 손으로 적어 두고 싶을 때 쓰는 데스크 플래너.",
      emoji: "📒",
      query: "플래너 노트",
      productKey: null
    },
    {
      id: "power-bank",
      title: "보조배터리·무선충전기",
      desc: "마감 직전 응모 폼을 작성할 때 휴대전화 배터리 걱정을 덜어 주는 충전기.",
      emoji: "🔋",
      query: "보조배터리",
      productKey: null
    },
    {
      id: "phone-grip",
      title: "스마트폰 그립톡·케이스",
      desc: "기프티콘 문자를 확인하고 응모 폼을 한 손으로 작성하기 편한 액세서리.",
      emoji: "📱",
      query: "스마트폰 그립톡",
      productKey: null
    }
  ],

  /* ── Google Analytics 4 ───────────────────────────────────────────── */
  // 예: "G-XXXXXXXXXX"  (비우면 GA 스크립트를 불러오지 않습니다)
  GA4_MEASUREMENT_ID: "",

  /* ── 운영 · 저장소 설정 ───────────────────────────────────────────── */
  // 전용 문의 이메일 개설 후 입력 (비워 두면 문의 이메일을 노출하지 않습니다)
  CONTACT_EMAIL: "",
  DATA_PATH: "data/events.json",
  // 내 응모 상태 저장 키 (localStorage)
  APPLICATIONS_STORAGE_KEY: "deuktemNote.applications.v1",
  THEME_STORAGE_KEY: "deuktemNote.theme",
  HIDE_ENDED_STORAGE_KEY: "deuktemNote.hideEnded.v1"
};

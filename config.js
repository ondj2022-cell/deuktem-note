/* ============================================================================
 * 득템노트 (Deuktem Note) — 사이트 설정 파일
 * ----------------------------------------------------------------------------
 * 이 파일의 값만 채우면 Google AdSense · 쿠팡 파트너스 · GA4 · 문의 이메일이
 * 즉시 켜집니다. 비워 두면 해당 기능은 꺼지고 광고 박스는 표시되지 않습니다.
 *
 * ★ 수정 후에는 새로고침(Ctrl+Shift+R)으로 확인하세요.
 * ========================================================================== */
window.DEUKTEM_CONFIG = {
  /* ── 사이트 기본 정보 ─────────────────────────────────────────────── */
  SITE_NAME: "득템노트",
  // 배포 후 실제 주소로 바꾸세요. (canonical · OG · 공유 링크에 사용)
  SITE_URL: "https://ondj2022-cell.github.io/deuktem-note",

  /* ── Google AdSense ───────────────────────────────────────────────── */
  // 예: "ca-pub-1234567890123456"  (비우면 광고 박스를 표시하지 않음)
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
  // 제휴 링크(AFFILIATE_URL_MAP·productKey 딥링크·lptag 검색 링크)에 sponsored 가 붙습니다.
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
  // 상품이 없을 때 쓰는 쿠팡 검색 URL. lptag(파트너스 추적 코드)가 붙어 있어
  // 제휴 링크로 동작하며 sponsored 가 적용됩니다. {tag} 는 아래 태그로 치환됩니다.
  COUPANG_SEARCH_TEMPLATE: "https://www.coupang.com/np/search?q={query}&channel=user&lptag={tag}",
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

  // 목록 인피드 광고(카드 12개마다 1개, 최대 3개) 전용 항목. 슬롯마다 회전해 3개씩 보여줍니다.
  COUPANG_INFEED_ITEMS: [
    { id: "gift-wrap", title: "선물 포장 용품", desc: "당첨 선물·기프티콘을 전할 때 쓰는 포장지·리본·쇼핑백.", emoji: "🎁", query: "선물 포장 용품", productKey: null },
    { id: "storage-box", title: "수납 정리함·생활용품", desc: "경품과 생활용품을 한곳에 정리해 두기 좋은 수납함.", emoji: "🧺", query: "수납 정리함", productKey: null },
    { id: "card-wallet", title: "기프티콘·쿠폰 보관 카드지갑", desc: "쿠폰과 카드를 한곳에 모아 두기 편한 카드지갑.", emoji: "👛", query: "카드 지갑", productKey: null },
    { id: "power-bank", title: "보조배터리·무선충전기", desc: "마감 직전 응모 폼을 작성할 때 휴대전화 배터리 걱정을 덜어 주는 충전기.", emoji: "🔋", query: "보조배터리", productKey: null },
    { id: "drip-coffee", title: "드립백·원두 홈카페 세트", desc: "커피 기프티콘을 기다리는 동안 집에서 즐기기 좋은 드립백·원두.", emoji: "☕", query: "드립백 커피", productKey: null }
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

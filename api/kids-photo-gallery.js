// [ADD] 2026-12-08
// 한국관광콘텐츠랩 "관광사진 정보"(PhotoGalleryService1)를 대신 호출해 주는 프록시 함수.
// 아이랑 나들이 장소 상세페이지의 "📷 사진" 칸에서, TourAPI 장소별 사진이 부족한 장소를 보충하는 용도다.
// (기존 파일은 건드리지 않고 같은 api/ 폴더에 새 파일로 추가한다. 배포하면 https://<프로젝트>.vercel.app/api/kids-photo-gallery 로 호출할 수 있다.)
//
// 사용법 (scripts/fetch_kids_gallery.py 가 이 모양으로 호출한다)
//   1) 키워드로 갤러리(제목) 찾기:   GET /api/kids-photo-gallery?keyword=곡교천%20은행나무길
//      → { "items": [ { "title", "url", "location", "by", "month", "keywords", "id" }, ... ], "totalCount": N }   (제목으로 그룹화된 목록 — gallerySearchList1)
//   2) 그 제목의 사진 여러 장 받기:  GET /api/kids-photo-gallery?title=곡교천은행나무길
//      → 같은 모양의 items (그 갤러리의 사진들 — galleryDetailList1)
//   numOfRows 는 선택(기본 10, 최대 30). 결과가 없으면 { "items": [] }, 호출이 실패하면 { "error": "..." }.
//
// 환경변수: TOUR_API_KEY (kids-image-search.js 와 같은 값)
//   ※ 공공데이터포털에서 "한국관광공사_관광사진정보" 활용신청을 해 둔 키여야 응답한다(서비스별로 신청이 따로 있다).

const BASE = 'https://apis.data.go.kr/B551011/PhotoGalleryService1/';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'https://hohoplaylab.com');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const serviceKey = process.env.TOUR_API_KEY;
  if (!serviceKey) {
    res.status(500).json({ error: 'TOUR_API_KEY 환경변수가 설정되어 있지 않습니다.' });
    return;
  }

  const title = (req.query.title || '').toString().trim();
  const keyword = (req.query.keyword || '').toString().trim();
  if (!title && !keyword) {
    res.status(400).json({ error: 'keyword 또는 title 쿼리 파라미터가 필요합니다.' });
    return;
  }
  const n = parseInt(req.query.numOfRows, 10);
  const numOfRows = Number.isFinite(n) && n > 0 ? Math.min(n, 30) : 10;

  const op = title ? 'galleryDetailList1' : 'gallerySearchList1';
  const q = title ? `&title=${encodeURIComponent(title)}` : `&keyword=${encodeURIComponent(keyword)}`;
  // serviceKey 는 kids-intro.js 와 같은 방식으로 그대로 이어 붙인다(이중 인코딩 방지).
  const url =
    `${BASE}${op}?serviceKey=${serviceKey}` +
    `&MobileOS=ETC&MobileApp=hohoplaylab&_type=json&numOfRows=${numOfRows}&pageNo=1${q}`;

  try {
    const apiRes = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      }
    });
    const text = await apiRes.text();

    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      res.status(502).json({ error: `사진정보 API 응답이 JSON이 아님(HTTP ${apiRes.status}): ${text.slice(0, 200)}` });
      return;
    }

    const header = data && data.response && data.response.header;
    if (!header || (header.resultCode !== '0000' && header.resultCode !== '00')) {
      // 일일 요청 제한 등은 response.header 없이 최상위 JSON 으로 내려오므로 실제 메시지를 그대로 보여 준다.
      const why = (header && header.resultMsg) || (data && (data.resultMsg || data.errMsg || data.message)) || JSON.stringify(data || text).slice(0, 200);
      const code = (header && header.resultCode) || (data && data.resultCode) || '';
      res.status(502).json({ error: `사진정보 API 오류${code ? ` (${code})` : ''}: ${why}` });
      return;
    }

    const body = data.response.body || {};
    const raw = (body.items && body.items.item) || [];
    // 결과가 1건이면 배열이 아니라 객체 하나만 내려오고, 0건이면 items 가 빈 문자열이다.
    const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);

    const items = list
      .filter((it) => it && it.galWebImageUrl)
      .map((it) => ({
        id: it.galContentId || '',
        title: it.galTitle || '',
        url: it.galWebImageUrl || '',
        location: it.galPhotographyLocation || '',
        by: it.galPhotographer || '',
        month: it.galPhotographyMonth || '',
        keywords: it.galSearchKeyword || ''
      }));

    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ items, totalCount: Number(body.totalCount || 0) });
  } catch (e) {
    res.status(502).json({ error: `사진정보 API 호출 실패: ${e.message || e}` });
  }
};

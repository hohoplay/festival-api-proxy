// [ADD] 2026-12-08
// 아이랑 나들이 장소 한 곳의 "사진 목록 전체"를 TourAPI(detailImage2)에서 가져오는 프록시 함수.
// kids-image-search.js 는 대표 사진 1장(firstimage)만 돌려주므로, 상세페이지의 "📷 사진" 칸에 쓸 여러 장은 이 엔드포인트로 받는다.
// (기존 파일은 건드리지 않고 같은 api/ 폴더에 새 파일로 추가한다. 배포하면 https://<프로젝트>.vercel.app/api/kids-images 로 호출할 수 있다.)
//
// 사용법:  GET /api/kids-images?contentId=126508
//   → { "items": [ { "url": "https://tong.visitkorea.or.kr/....jpg", "small": "...", "name": "...", "type": "Type1", "serial": "..." }, ... ] }
//   → 사진이 없으면 { "items": [] }, TourAPI 호출이 실패하면 { "error": "..." }
//   type 은 공공누리 유형(cpyrhtDivCd: Type1 = 출처표시, Type3 = 출처표시+변경금지 등). 어떤 유형을 쓸지는 호출하는 쪽(scripts/fetch_kids_photos.py)이 고른다.
//
// 환경변수: TOUR_API_KEY (kids-image-search.js · kids-intro.js 와 같은 값)

const BASE_URL = 'https://apis.data.go.kr/B551011/KorService2/detailImage2';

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

  const contentId = (req.query.contentId || '').toString().trim();
  if (!/^\d+$/.test(contentId)) {
    res.status(400).json({ error: 'contentId(숫자) 쿼리 파라미터가 필요합니다.' });
    return;
  }

  // serviceKey 는 kids-intro.js 와 같은 방식으로 그대로 이어 붙인다(이중 인코딩 방지).
  const url =
    `${BASE_URL}?serviceKey=${serviceKey}` +
    `&MobileOS=ETC&MobileApp=hohoplaylab&_type=json` +
    `&contentId=${contentId}&imageYN=Y&numOfRows=20&pageNo=1`;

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
      res.status(502).json({ error: `TourAPI 응답이 JSON이 아님: ${text.slice(0, 200)}` });
      return;
    }

    const header = data && data.response && data.response.header;
    if (!header || (header.resultCode !== '0000' && header.resultCode !== '00')) {
      const why = (header && header.resultMsg) || (data && (data.resultMsg || data.errMsg || data.message)) || JSON.stringify(data || text).slice(0, 200);
      const code = (header && header.resultCode) || (data && data.resultCode) || '';
      res.status(502).json({ error: `TourAPI 오류${code ? ` (${code})` : ''}: ${why}` });
      return;
    }

    const rawItems = (data.response.body && data.response.body.items && data.response.body.items.item) || [];
    // TourAPI는 결과가 1건이면 배열이 아니라 객체 하나만 내려주는 경우가 있어 보정한다(items 가 빈 문자열일 수도 있다).
    const list = Array.isArray(rawItems) ? rawItems : (rawItems && typeof rawItems === 'object' ? [rawItems] : []);

    const items = list
      .filter((it) => it && it.originimgurl)
      .map((it) => ({
        url: it.originimgurl || '',
        small: it.smallimageurl || '',
        name: it.imgname || '',
        type: it.cpyrhtDivCd || '',
        serial: it.serialnum || ''
      }));

    // 사진은 거의 바뀌지 않으므로 하루 동안 Vercel 쪽에 캐시해 TourAPI 호출을 아낀다.
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ items });
  } catch (e) {
    res.status(502).json({ error: `TourAPI 호출 실패: ${e.message || e}` });
  }
};

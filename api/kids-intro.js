// [ADD] 2026-11-26
// 아이랑 나들이 장소의 "공식 부가정보"(주차·유모차 대여·반려동물·체험 안내·쉬는 날 등)를
// TourAPI(detailIntro2)에서 그대로 가져와 주는 프록시 함수.
// 기존 intro.js 는 축제(contentTypeId=15) 전용 필드만 골라 돌려줘서, 관광지(12)·문화시설(14)·레포츠(28)용으로
// 받은 필드를 하나도 버리지 않고 그대로 돌려주는 별도 엔드포인트로 추가했다. (기존 파일은 건드리지 않는다.)
//
// 사용법:  GET /api/kids-intro?contentId=126508&contentTypeId=12
//   → { "item": { "parking": "...", "chkpet": "...", ... } }   (결과가 없으면 { "item": {} })
// 환경변수: TOUR_API_KEY (kids-image-search.js 와 같은 값)

const BASE_URL = 'https://apis.data.go.kr/B551011/KorService2/detailIntro2';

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
  const contentTypeId = (req.query.contentTypeId || '').toString().trim();
  if (!/^\d+$/.test(contentId) || !/^\d+$/.test(contentTypeId)) {
    res.status(400).json({ error: 'contentId, contentTypeId(숫자) 쿼리 파라미터가 필요합니다.' });
    return;
  }

  const url =
    `${BASE_URL}?serviceKey=${serviceKey}` +
    `&MobileOS=ETC&MobileApp=hohoplaylab&_type=json` +
    `&contentId=${contentId}&contentTypeId=${contentTypeId}`;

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
      res.status(502).json({ error: `TourAPI 오류: ${header ? header.resultMsg : '알 수 없음'}` });
      return;
    }

    const items = data.response.body && data.response.body.items;
    let item = {};
    if (items && items !== '') {
      const one = Array.isArray(items.item) ? items.item[0] : items.item;
      if (one && typeof one === 'object') item = one;
    }
    res.status(200).json({ item });
  } catch (e) {
    res.status(502).json({ error: `TourAPI 호출 실패: ${e.message || e}` });
  }
};

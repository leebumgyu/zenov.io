const notice = `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>ZENOV LIFE</title>
  </head>
  <body>
    <main><h1>ZENOV LIFE</h1><p>현재 사이트 운영을 중단했습니다.</p></main>
  </body>
</html>`;

module.exports = function siteOffline(_request, response) {
  response.writeHead(503, {
    'Cache-Control': 'no-store',
    'Content-Type': 'text/html; charset=utf-8'
  });
  response.end(notice);
};

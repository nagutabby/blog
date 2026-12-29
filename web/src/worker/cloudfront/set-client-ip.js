// @ts-nocheck CloudFront Functions provide the event object at runtime.
function handler(event) {
  var request = event.request;
  // クライアントが同じ名前で送ってきた値は上書きする
  request.headers['x-blog-client-ip'] = { value: event.viewer.ip };
  return request;
}

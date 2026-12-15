// Stand-in backend for the proxy check: reports the request exactly as the
// frontend's rewrite forwarded it, and sets two cookies so we can see whether
// every Set-Cookie survives the trip back. Test tooling only; never deployed.
import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3001);

createServer((req, res) => {
  const body = JSON.stringify({
    method: req.method,
    url: req.url,
    remoteAddress: req.socket.remoteAddress,
    headers: req.headers,
  });
  res.writeHead(200, {
    "content-type": "application/json",
    "set-cookie": [
      "__Secure-styleup.session_token=signed-value; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax",
      "__Secure-styleup.other=2; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax",
    ],
  });
  res.end(body);
}).listen(port, "127.0.0.1", () => console.log(`echo backend on ${port}`));

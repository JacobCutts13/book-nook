import {createHash, timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
const digest = value => createHash('sha256').update(value).digest();
export default function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  const invite = process.env.ROOM_INVITE;
  const token = req.query.invite;
  const valid = value => typeof value === 'string' && invite && timingSafeEqual(digest(value),digest(invite));
  if(valid(token)){
    res.setHeader('Set-Cookie','room='+invite+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000');
    return res.redirect(303,'/');
  }
  if(!valid(req.headers.cookie?.match(/(?:^|; *)room=([^;]+)/)?.[1])) return res.status(403).send('Supervisor is a private study room. Open your invitation link to enter.');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  return res.send(readFileSync(process.cwd()+'/shell.html','utf8'));
}

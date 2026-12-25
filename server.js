import http from 'node:http';
import handler from './src/app.js';
const port=Number(process.env.PORT||3000);
http.createServer(handler).listen(port,()=>console.log(`Dellivery NDR Rescue listening on http://localhost:${port}`));

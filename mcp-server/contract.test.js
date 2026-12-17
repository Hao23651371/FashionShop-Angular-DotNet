import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';

const api=createServer(async(req,res)=>{
 let body='';
 for await (const chunk of req) body+=chunk;
 res.setHeader('Content-Type','application/json');
 res.end(JSON.stringify({key:req.headers['x-api-key'],method:req.method,url:req.url,body}));
});
api.listen(0,'127.0.0.1');
await once(api,'listening');
const client=new Client({name:'local-contract-test',version:'1'});
try{
 await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./index.js',import.meta.url))],env:{MCP_READ:'read-test',MCP_COUPON_WRITE:'write-test',FASHIONSHOP_API:'http://127.0.0.1:'+api.address().port+'/api/v1/'}}));
 const paths={check_low_stock:'low-stock',get_revenue_summary:'revenue-summary',create_promotional_coupon:'coupons',search_products:'products/search',get_latest_products:'products/latest',get_recent_sales:'recent-sales',get_stock_history:'stock-history'};
 const {tools}=await client.listTools();
 assert.equal(tools.length,7);
 for(const {name} of tools){
  const write=paths[name]==='coupons';
  const args=write?{code:'TEST10',name:'Test promo',discountType:'PERCENT',discountValue:10}:{};
  const r=await client.callTool({name,arguments:args});
  assert(!r.isError,r.content[0].text);
  const data=JSON.parse(r.content[0].text);
  assert.equal(data.key,write?'write-test':'read-test');
  assert.equal(data.method,write?'POST':'GET');
  assert.equal(data.url.split('?')[0],'/api/v1/mcp/'+paths[name]);
  if(write)assert.equal(JSON.parse(data.body).code,args.code);
  console.log(name,'OK');
 }
}finally{await client.close();api.close();}

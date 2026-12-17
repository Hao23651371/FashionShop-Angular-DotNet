import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import dotenv from 'dotenv';
import {fileURLToPath} from 'node:url';
dotenv.config({path:fileURLToPath(new URL('.env',import.meta.url)),quiet:true});
const server = new McpServer({name:'FashionShop Admin AI Copilot',version:'1.0.0'});
const base = new URL(process.env.FASHIONSHOP_API || 'http://localhost:5000/api/v1/');
if(base.protocol!=='https:' && !(base.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(base.hostname))) throw Error('Use HTTPS for remote APIs');
function request(path,write=false){
  return async args=>{
    const key=process.env[write?'MCP_COUPON_WRITE':'MCP_READ'];
    const fail=text=>({isError:true,content:[{type:'text',text}]});
    if(!key)return fail('Chưa cấu hình khóa API cho thao tác này.');
    const url=new URL('mcp/'+path,base);
    const headers={'X-Api-Key':key};
    const options={headers,redirect:'error',signal:AbortSignal.timeout(15000)};
    if(write){
      headers['Content-Type']='application/json';
      options.method='POST';
      options.body=JSON.stringify(args);
    }else for(const [k,v] of Object.entries(args))if(v!=null)url.searchParams.set(k,String(v));
    try{
      const res=await fetch(url,options);
      if(!res.ok)return fail('FashionShop API HTTP '+res.status);
      return {content:[{type:'text',text:JSON.stringify(await res.json())}]};
    }catch{return fail('Không nhận được phản hồi hợp lệ từ FashionShop API.');}
  }
}
server.tool(
  "check_low_stock",
  "Kiểm tra và cảnh báo danh sách các biến thể sản phẩm (size, màu) có tồn kho nhỏ hơn hoặc bằng một ngưỡng nhất định.",
  {
    threshold: z
      .number()
      .int()
      .min(0)
      .max(1000)
      .default(5)
      .describe("Ngưỡng số lượng tồn kho cần cảnh báo (mặc định là 5)")
  },
  request("low-stock"));
server.tool(
  "get_revenue_summary",
  "Thống kê tổng doanh thu thực tế (chỉ tính đơn hàng COMPLETED) và tổng quan số lượng các trạng thái đơn hàng trong N ngày gần nhất.",
  {
    days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .default(7)
      .describe("Số ngày cần thống kê tính ngược từ hiện tại (mặc định 7 ngày)")
  },
  request("revenue-summary"));
server.tool(
  "create_promotional_coupon",
  "Tạo mã giảm giá khuyến mãi mới vào database với các quy tắc kiểm tra nghiêm ngặt (chống trùng mã, giới hạn % và số tiền).",
  {
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,20}$/, "Mã coupon chỉ chứa chữ in hoa, chữ số, dấu gạch ngang/dưới (3 đến 20 ký tự)")
      .describe("Mã giảm giá (ví dụ: FLASH10, SALE2026, VIP50)"),
    name: z
      .string()
      .trim()
      .min(3, "Tên chương trình phải có ít nhất 3 ký tự")
      .max(150, "Tên chương trình tối đa 150 ký tự")
      .describe("Tên hoặc mô tả ngắn của chương trình khuyến mãi"),
    discountType: z
      .enum(["PERCENT", "FIXED_AMOUNT"])
      .describe("Loại giảm giá: 'PERCENT' (% đơn hàng) hoặc 'FIXED_AMOUNT' (số tiền cố định VNĐ)"),
    discountValue: z
      .number()
      .positive("Giá trị giảm giá phải lớn hơn 0")
      .describe("Giá trị giảm: Nếu PERCENT thì từ 1 đến 50 (%); nếu FIXED_AMOUNT thì số tiền VNĐ cụ thể (tối đa 2.000.000 VNĐ)"),
    maxDiscount: z
      .number()
      .positive("Số tiền giảm tối đa phải lớn hơn 0")
      .optional()
      .describe("Số tiền giảm tối đa (VNĐ) khi áp dụng PERCENT (không bắt buộc)"),
    minOrderValue: z
      .number()
      .min(0, "Giá trị đơn tối thiểu không được âm")
      .default(0)
      .describe("Giá trị đơn hàng tối thiểu để áp dụng mã (VNĐ, mặc định 0)"),
    quantity: z
      .number()
      .int()
      .min(1, "Số lượng mã phải từ 1 trở lên")
      .max(10000, "Số lượng mã tối đa 10.000")
      .default(100)
      .describe("Tổng số lượt sử dụng của mã (mặc định 100)"),
    durationDays: z
      .number()
      .int()
      .min(1, "Thời hạn tối thiểu là 1 ngày")
      .max(365, "Thời hạn tối đa là 365 ngày")
      .default(30)
      .describe("Thời hạn hiệu lực của mã tính theo ngày kể từ hôm nay (mặc định 30 ngày)")
  },
  request("coupons",true));
server.tool(
  "search_products",
  "Tìm kiếm sản phẩm theo tên sản phẩm hoặc tên danh mục (để trống từ khóa sẽ liệt kê sản phẩm mới nhất) kèm ngày tạo created_at, giá, giá sale, trạng thái và tổng tồn kho biến thể.",
  {
    keyword: z
      .string()
      .trim()
      .optional()
      .default("")
      .describe("Từ khóa tên sản phẩm hoặc tên danh mục thời trang (ví dụ: áo sơ mi, đầm, quần tây). Để trống nếu muốn lấy sản phẩm mới nhất."),
    status: z
      .enum(["ALL", "ACTIVE", "INACTIVE"])
      .default("ALL")
      .describe("Lọc trạng thái sản phẩm: ALL (tất cả - mặc định), ACTIVE (đang bán), INACTIVE (đang ẩn)"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10)
      .describe("Số lượng sản phẩm tối đa trả về (mặc định 10)")
  },
  request("products/search"));
server.tool(
  "get_latest_products",
  "Lấy danh sách các sản phẩm được thêm mới nhất vào hệ thống (sắp xếp theo ngày tạo created_at mới nhất trước), có thể lọc trong N ngày gần đây, kèm danh mục, giá, giá sale, trạng thái và tổng tồn kho.",
  {
    days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .optional()
      .describe("Tùy chọn: chỉ lấy các sản phẩm được tạo trong N ngày gần đây (bỏ trống để lấy mới nhất từ trước đến nay)"),
    status: z
      .enum(["ALL", "ACTIVE", "INACTIVE"])
      .default("ALL")
      .describe("Lọc trạng thái sản phẩm: ALL (tất cả - mặc định), ACTIVE, INACTIVE"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10)
      .describe("Số lượng sản phẩm mới nhất cần lấy (mặc định 10)")
  },
  request("products/latest"));
server.tool(
  "get_recent_sales",
  "Liệt kê chi tiết các đơn/món hàng vừa được đặt gần đây (mã đơn, thời gian tạo, tên người đặt, sản phẩm, trạng thái đơn hàng như Chờ xác nhận/Đang giao/Thành công, trạng thái thanh toán, phương thức thanh toán, giảm giá và tổng thanh toán order_total_amount; không trả phí ship) và top sản phẩm bán chạy nhất trong N ngày.",
  {
    days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .default(30)
      .describe("Số ngày cần lấy lịch sử bán hàng tính ngược từ hiện tại (mặc định 30 ngày)"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20)
      .describe("Số lượng dòng giao dịch tối đa cần trả về (mặc định 20)"),
    status: z
      .enum(["ALL", "EXCLUDE_CANCELLED", "PENDING", "CONFIRMED", "SHIPPING", "COMPLETED", "CANCELLED"])
      .default("EXCLUDE_CANCELLED")
      .describe("Bộ lọc trạng thái đơn: EXCLUDE_CANCELLED (bỏ qua đơn hủy - mặc định), ALL, PENDING, CONFIRMED, SHIPPING, COMPLETED, CANCELLED")
  },
  request("recent-sales"));
server.tool(
  "get_stock_history",
  "Tra cứu lịch sử nhập kho, kiểm kê/điều chỉnh kho (hoặc xuất bán/hoàn kho) kèm thông tin người thực hiện (họ tên, email, vai trò), mã phiếu (receipt_code), số lượng thay đổi, tồn kho sau thay đổi, nhà cung cấp, giá nhập, lý do và thời gian.",
  {
    type: z
      .enum(["IMPORT_AND_AUDIT", "IMPORT", "ADJUSTMENT", "SALE", "CANCELLED_ORDER", "ALL"])
      .default("IMPORT_AND_AUDIT")
      .describe("Loại biến động kho: IMPORT_AND_AUDIT (nhập kho & kiểm kê - mặc định), IMPORT (chỉ nhập kho), ADJUSTMENT (chỉ kiểm kê/điều chỉnh), SALE (xuất bán), CANCELLED_ORDER (hoàn kho), ALL (tất cả)"),
    days: z
      .number()
      .int()
      .min(1)
      .max(365)
      .default(30)
      .describe("Số ngày cần xem tính ngược từ hiện tại (mặc định 30 ngày)"),
    keyword: z
      .string()
      .trim()
      .optional()
      .default("")
      .describe("Từ khóa lọc theo tên sản phẩm, SKU, mã phiếu, tên/email người thực hiện hoặc nhà cung cấp (tùy chọn)"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20)
      .describe("Số lượng dòng lịch sử tối đa trả về (mặc định 20)")
  },
  request("stock-history"));
await server.connect(new StdioServerTransport());

const fetch = require('node-fetch');
export default async function handler(req, res) {
  // 允许跨域请求
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // 处理 OPTIONS 预检请求
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: '仅支持 POST 请求' });
  }

  const { orderNumber, email, phone } = req.body;

  // 验证输入
  if (!orderNumber || (!email && !phone)) {
    return res.status(400).json({ error: '请提供订单号和邮箱或手机号' });
  }

  const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN;
  const SHOP = 'buttonvena.myshopify.com';

  try {
    // 查询订单
    const orderName = orderNumber.startsWith('#') ? orderNumber : `#${orderNumber}`;
    const ordersResponse = await fetch(
      `https://${SHOP}/admin/api/2026-01/orders.json?status=any&name=${encodeURIComponent(orderName)}&limit=1`,
      {
        headers: {
          'X-Shopify-Access-Token': ADMIN_TOKEN,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!ordersResponse.ok) {
      throw new Error('Shopify API 请求失败');
    }

    const ordersData = await ordersResponse.json();
    
    if (!ordersData.orders || ordersData.orders.length === 0) {
      return res.status(404).json({ error: '未找到该订单,请检查订单号是否正确' });
    }

    const order = ordersData.orders[0];

    // 验证邮箱或手机号
    let verified = false;
    
    if (email && order.email) {
      verified = order.email.toLowerCase() === email.toLowerCase();
    }
    
    if (!verified && phone && order.phone) {
      const cleanPhone = phone.replace(/\D/g, '');
      const orderPhone = order.phone.replace(/\D/g, '');
      verified = orderPhone.includes(cleanPhone) || cleanPhone.includes(orderPhone);
    }

    if (!verified) {
      return res.status(403).json({ error: '邮箱或手机号与订单信息不匹配' });
    }

    // 构建返回的物流信息
    const trackingInfo = {
      success: true,
      orderNumber: order.order_number,
      orderName: order.name,
      createdAt: order.created_at,
      financialStatus: order.financial_status,
      fulfillmentStatus: order.fulfillment_status,
      totalPrice: order.total_price,
      currency: order.currency,
      fulfillments: order.fulfillments ? order.fulfillments.map(f => ({
        id: f.id,
        status: f.status,
        trackingCompany: f.tracking_company,
        trackingNumber: f.tracking_number,
        trackingUrl: f.tracking_url,
        trackingNumbers: f.tracking_numbers,
        trackingUrls: f.tracking_urls,
        shipmentStatus: f.shipment_status,
        createdAt: f.created_at,
        updatedAt: f.updated_at,
        items: f.line_items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price
        }))
      })) : [],
      lineItems: order.line_items.map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price
      }))
    };

    return res.status(200).json(trackingInfo);

  } catch (error) {
    console.error('Error:', error);
    return res.status(500).json({ error: '服务器错误,请稍后重试' });
  }
}

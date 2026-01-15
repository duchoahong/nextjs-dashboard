import postgres from 'postgres';
import {
  CustomerField,
  CustomersTableType,
  Invoice,
  InvoiceForm,
  InvoicesTable,
  LatestInvoiceRaw,
  Revenue,
} from './definitions';
import { formatCurrency } from './utils';

import { customers, invoices, revenue } from './placeholder-data';
import { randomUUID } from 'crypto';

const sql = postgres(process.env.POSTGRES_URL!, { ssl: 'require' });

export async function fetchRevenue() {
  try {
    // Artificially delay a response for demo purposes.
    // Don't do this in production :)

    // console.log('Fetching revenue data...');
    // await new Promise((resolve) => setTimeout(resolve, 3000));

    // const data = await sql<Revenue[]>`SELECT * FROM revenue`;

    await new Promise((resolve) => setTimeout(resolve, 3000));

    const data = revenue;

    console.log('Data fetch completed after 3 seconds.');

    return data;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch revenue data.');
  }
}

export async function fetchLatestInvoices() {
  try {
    // const data = await sql<LatestInvoiceRaw[]>`
    //   SELECT invoices.amount, customers.name, customers.image_url, customers.email, invoices.id
    //   FROM invoices
    //   JOIN customers ON invoices.customer_id = customers.id
    //   ORDER BY invoices.date DESC
    //   LIMIT 5`;

    const customersMap = new Map(customers.map(c => [c.id, c]));

    const joinedData = invoices.map(invoice => {
      const customer = customersMap.get(invoice.customer_id);
      return {
        // Lưu ý: Trong data mẫu `invoices` không có trường `id`, nên giá trị này sẽ là undefined
        // id: invoice.id
        id: randomUUID(),
        // Dữ liệu tạm thời để xử lý sắp xếp
        date: invoice.date,

        // Các trường SELECT yêu cầu
        amount: invoice.amount,
        name: customer ? customer.name : '',
        image_url: customer ? customer.image_url : '',
        email: customer ? customer.email : '',
      };
    });

    // Bước 2: ORDER BY date DESC (Sắp xếp ngày giảm dần)
    joinedData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Bước 3: LIMIT 5 (Lấy 5 phần tử đầu)
    const limitedData = joinedData.slice(0, 5);

    // Bước 4: SELECT (Loại bỏ trường 'date' thừa vì SQL không select nó, chỉ dùng để sort)
    const data = limitedData.map(({ date, ...rest }) => rest);

    await new Promise((resolve) => setTimeout(resolve, 4000));

    const latestInvoices = data.map((invoice) => ({
      ...invoice,
      amount: formatCurrency(invoice.amount),
    }));
    return latestInvoices;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch the latest invoices.');
  }
}

export async function fetchCardData() {
  try {
    // You can probably combine these into a single SQL query
    // However, we are intentionally splitting them to demonstrate

    await new Promise((resolve) => setTimeout(resolve, 1000));

    const numberOfInvoices = invoices.length;
    const numberOfCustomers = customers.length;

    const invoiceStatus = invoices.reduce(
      (acc, invoice) => {
        if (invoice.status === 'paid') {
          acc.paid += invoice.amount;
        }

        else if (invoice.status === 'pending') {
          acc.pending += invoice.amount;
        }

        return acc;
      },
      { paid: 0, pending: 0 }
    );
    const totalPaidInvoices = formatCurrency(invoiceStatus.paid ?? '0');
    const totalPendingInvoices = formatCurrency(invoiceStatus.pending ?? '0');

    return {
      numberOfCustomers,
      numberOfInvoices,
      totalPaidInvoices,
      totalPendingInvoices,
    };
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch card data.');
  }
}

const ITEMS_PER_PAGE = 6;
export async function fetchFilteredInvoices(
  query: string,
  currentPage: number,
) {
  const offset = (currentPage - 1) * ITEMS_PER_PAGE;

  try {
    // const invoices = await sql<InvoicesTable[]>`
    //   SELECT
    //     invoices.id,
    //     invoices.amount,
    //     invoices.date,
    //     invoices.status,
    //     customers.name,
    //     customers.email,
    //     customers.image_url
    //   FROM invoices
    //   JOIN customers ON invoices.customer_id = customers.id
    //   WHERE
    //     customers.name ILIKE ${`%${query}%`} OR
    //     customers.email ILIKE ${`%${query}%`} OR
    //     invoices.amount::text ILIKE ${`%${query}%`} OR
    //     invoices.date::text ILIKE ${`%${query}%`} OR
    //     invoices.status ILIKE ${`%${query}%`}
    //   ORDER BY invoices.date DESC
    //   LIMIT ${ITEMS_PER_PAGE} OFFSET ${offset}
    // `;

    let joinedData = invoices.map((invoice, index) => {
      const customer = customers.find((c) => c.id === invoice.customer_id);
      return {
        id: randomUUID(), // Giả lập invoices.id
        customer_id: customer?.id,
        amount: invoice.amount,
        date: invoice.date,
        status: invoice.status,
        name: customer ? customer.name : 'Unknown', // customers.name
        email: customer ? customer.email : 'Unknown', // customers.email
        image_url: customer ? customer.image_url : '', // customers.image_url
      };
    });

    // 2. WHERE ... ILIKE: Lọc dữ liệu
    if (query) {
      const lowerQuery = query.toLowerCase();
      joinedData = joinedData.filter((item) => {
        return (
          item.name.toLowerCase().includes(lowerQuery) || // customers.name ILIKE
          item.email.toLowerCase().includes(lowerQuery) || // customers.email ILIKE
          item.amount.toString().includes(lowerQuery) || // invoices.amount::text ILIKE
          item.date.includes(lowerQuery) || // invoices.date::text ILIKE
          item.status.toLowerCase().includes(lowerQuery) // invoices.status ILIKE
        );
      });
    }

    // 3. ORDER BY invoices.date DESC
    joinedData.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return dateB - dateA; // Mới nhất lên đầu
    });

    // 4. LIMIT & OFFSET
    // Offset = (Trang hiện tại - 1) * Số item mỗi trang
    // const offset = (currentPage - 1) * ITEMS_PER_PAGE;
    const searchedInvoices = joinedData.slice(offset, offset + ITEMS_PER_PAGE);
    
    return searchedInvoices;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch invoices.');
  }
}

export async function fetchInvoicesPages(query: string) {
  try {
  //   const data = await sql`SELECT COUNT(*)
  //   FROM invoices
  //   JOIN customers ON invoices.customer_id = customers.id
  //   WHERE
  //     customers.name ILIKE ${`%${query}%`} OR
  //     customers.email ILIKE ${`%${query}%`} OR
  //     invoices.amount::text ILIKE ${`%${query}%`} OR
  //     invoices.date::text ILIKE ${`%${query}%`} OR
  //     invoices.status ILIKE ${`%${query}%`}
  // `;

  //   const totalPages = Math.ceil(Number(data[0].count) / ITEMS_PER_PAGE);

    const lowerQuery = query.toLowerCase();

    // 1. JOIN & FILTER (Mô phỏng WHERE ILIKE)
    // Thay vì lấy dữ liệu chi tiết, ta chỉ cần danh sách các phần tử thỏa mãn điều kiện
    const filteredInvoices = invoices.filter((invoice) => {
      // Tìm customer tương ứng (Mô phỏng JOIN)
      const customer = customers.find((c) => c.id === invoice.customer_id);

      // Nếu dữ liệu bị lỗi không tìm thấy customer thì bỏ qua (tương tự Inner Join)
      if (!customer) return false;

      // Kiểm tra điều kiện tìm kiếm (Mô phỏng OR ... ILIKE)
      return (
        customer.name.toLowerCase().includes(lowerQuery) ||        // customers.name
        customer.email.toLowerCase().includes(lowerQuery) ||       // customers.email
        invoice.amount.toString().includes(lowerQuery) ||          // invoices.amount
        invoice.date.includes(lowerQuery) ||                       // invoices.date
        invoice.status.toLowerCase().includes(lowerQuery)          // invoices.status
      );
    });

    // 2. COUNT (*)
    const totalItems = filteredInvoices.length;

    // 3. Tính Total Pages
    const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
  
    return totalPages;
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch total number of invoices.');
  }
}

export async function fetchInvoiceById(id: string) {
  try {
    const data = await sql<InvoiceForm[]>`
      SELECT
        invoices.id,
        invoices.customer_id,
        invoices.amount,
        invoices.status
      FROM invoices
      WHERE invoices.id = ${id};
    `;

    const invoice = data.map((invoice) => ({
      ...invoice,
      // Convert amount from cents to dollars
      amount: invoice.amount / 100,
    }));

    return invoice[0];
  } catch (error) {
    console.error('Database Error:', error);
    throw new Error('Failed to fetch invoice.');
  }
}

export async function fetchCustomers() {
  try {
    // const customers = await sql<CustomerField[]>`
    //   SELECT
    //     id,
    //     name
    //   FROM customers
    //   ORDER BY name ASC
    // `;

    const ascCustomers = [...customers].sort((a, b) => {
      return a.name.localeCompare(b.name);
    });

    const selectCustomers = ascCustomers.map((customer) => ({
      id: customer.id,
      name: customer.name,
    }));

    return selectCustomers;
  } catch (err) {
    console.error('Database Error:', err);
    throw new Error('Failed to fetch all customers.');
  }
}

export async function fetchFilteredCustomers(query: string) {
  try {
    const data = await sql<CustomersTableType[]>`
		SELECT
		  customers.id,
		  customers.name,
		  customers.email,
		  customers.image_url,
		  COUNT(invoices.id) AS total_invoices,
		  SUM(CASE WHEN invoices.status = 'pending' THEN invoices.amount ELSE 0 END) AS total_pending,
		  SUM(CASE WHEN invoices.status = 'paid' THEN invoices.amount ELSE 0 END) AS total_paid
		FROM customers
		LEFT JOIN invoices ON customers.id = invoices.customer_id
		WHERE
		  customers.name ILIKE ${`%${query}%`} OR
        customers.email ILIKE ${`%${query}%`}
		GROUP BY customers.id, customers.name, customers.email, customers.image_url
		ORDER BY customers.name ASC
	  `;

    const customers = data.map((customer) => ({
      ...customer,
      total_pending: formatCurrency(customer.total_pending),
      total_paid: formatCurrency(customer.total_paid),
    }));

    return customers;
  } catch (err) {
    console.error('Database Error:', err);
    throw new Error('Failed to fetch customer table.');
  }
}

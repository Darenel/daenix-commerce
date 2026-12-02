create table outbox(id uuid primary key,aggregate_id uuid not null,topic text not null,payload text not null,created_at timestamptz not null default now(),published_at timestamptz);
create index outbox_pending on outbox(created_at) where published_at is null;
create table inbox(id uuid primary key,received_at timestamptz not null default now());
create table products(id uuid primary key,sku varchar(50) not null unique,name varchar(160) not null,price numeric(12,2) not null check(price>0),stock integer not null check(stock>=0));
create table orders(id uuid primary key,request_key varchar(128) not null unique,customer varchar(120) not null,product_id uuid not null,quantity integer not null check(quantity between 1 and 100),status text not null check(status in ('PENDING','CONFIRMED','REJECTED','PAID')),total numeric(16,2),created_at timestamptz not null default now());
create table notifications(id uuid primary key,order_id uuid not null,status text not null,message text not null,created_at timestamptz not null default now());
insert into products values ('20000000-0000-0000-0000-000000000001','DEMO-BB-01','Blind Box Demo',79.00,20),('20000000-0000-0000-0000-000000000002','DEMO-BB-02','Collectible Demo',89.00,10);

-- Demo menu seed (run after 0001_init.sql). Safe to re-run.
insert into public.categories (id, name, sort) values
  ('c1','برجر',1),('c2','بيتزا',2),('c3','مشويات',3),('c4','سلطات',4),('c5','حلويات ومشروبات',5)
on conflict (id) do update set name = excluded.name, sort = excluded.sort;

insert into public.menu_items (id, category_id, name, description, price, discount_percent, image_url, addons, spice, available, rating) values
  ('i1','c1','برجر كلاسيك','لحم بقري مشوي، جبن شيدر، خس وطماطم وصوص خاص',28,0,'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&q=80&auto=format&fit=crop','[{"name":"جبن إضافي","price":4},{"name":"بطاطس","price":8},{"name":"لحم إضافي","price":12}]',true,true,4.8),
  ('i2','c1','برجر دجاج مقرمش','صدر دجاج مقرمش مع صوص الثوم والمخلل',24,0,'https://images.unsplash.com/photo-1606755962773-d324e0a13086?w=800&q=80&auto=format&fit=crop','[{"name":"بطاطس","price":8},{"name":"صوص حار","price":2}]',true,true,4.6),
  ('i3','c2','بيتزا مارجريتا','عجينة طازجة، صوص طماطم، موزاريلا وريحان',35,0,'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800&q=80&auto=format&fit=crop','[{"name":"جبن إضافي","price":7},{"name":"خضار","price":5}]',false,true,4.7),
  ('i4','c2','بيتزا بيبروني','بيبروني بقري وموزاريلا وصوص خاص',42,0,'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=800&q=80&auto=format&fit=crop','[{"name":"جبن إضافي","price":7}]',true,true,4.9),
  ('i5','c3','مشكل مشويات','كباب وشيش طاووق وريش مع أرز وسلطة',65,0,'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800&q=80&auto=format&fit=crop','[{"name":"أرز إضافي","price":10},{"name":"حمص","price":9}]',true,true,4.9),
  ('i6','c3','شيش طاووق','مكعبات دجاج متبلة مشوية على الفحم',38,0,'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=800&q=80&auto=format&fit=crop','[{"name":"بطاطس","price":8}]',true,true,4.5),
  ('i7','c4','سلطة سيزر','خس روماني، دجاج مشوي، بارميزان وصوص سيزر',22,0,'https://images.unsplash.com/photo-1546793665-c74683f339c1?w=800&q=80&auto=format&fit=crop','[{"name":"دجاج إضافي","price":8}]',false,true,4.4),
  ('i8','c4','فتوش','خضار طازجة وخبز محمص ودبس رمان',18,0,'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=80&auto=format&fit=crop','[]',false,true,4.3),
  ('i9','c5','كنافة نابلسية','كنافة بالجبن والقطر مع فستق حلبي',20,0,'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=800&q=80&auto=format&fit=crop','[{"name":"قشطة","price":5}]',false,true,4.8),
  ('i10','c5','عصير برتقال طازج','برتقال يعصر عند الطلب بدون سكر مضاف',14,0,'https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=800&q=80&auto=format&fit=crop','[]',false,true,4.6)
on conflict (id) do update set name = excluded.name, description = excluded.description,
  price = excluded.price, discount_percent = excluded.discount_percent, image_url = excluded.image_url, addons = excluded.addons,
  spice = excluded.spice, available = excluded.available, rating = excluded.rating;

insert into public.delivery_zones (id, name, fee, min_order, eta_minutes) values
  ('z1','حي الياسمين',10,30,30),('z2','حي النرجس',12,30,35),('z3','حي الملقا',15,40,45)
on conflict (id) do update set name = excluded.name, fee = excluded.fee, min_order = excluded.min_order, eta_minutes = excluded.eta_minutes;

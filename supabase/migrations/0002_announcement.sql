-- Moving announcement bar (marquee) at the top of the customer site.
-- Run in Supabase Dashboard -> SQL Editor for existing projects
-- (new projects already get the column from 0001_init.sql).
-- Editable by the owner in /admin -> الإعدادات; empty text hides the bar.

alter table public.settings
  add column if not exists announcement text
  default '🔥 عرض اليوم: توصيل مجاني للطلبات فوق ١٠٠ ريال • برجر + بطاطس + مشروب بسعر خاص • اطلب الآن';

update public.settings
  set announcement = '🔥 عرض اليوم: توصيل مجاني للطلبات فوق ١٠٠ ريال • برجر + بطاطس + مشروب بسعر خاص • اطلب الآن'
  where id = 1 and announcement is null;

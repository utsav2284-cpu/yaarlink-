-- Store canonical enum IDs instead of UI translation keys or localized labels.
-- Display localization now happens in the application from these stable values.

update public.creators
set platform = case
  when lower(btrim(platform)) = 'instagram' then 'Instagram'
  when lower(btrim(platform)) = 'youtube' then 'YouTube'
  when lower(btrim(platform)) in ('both', 'both instagram & youtube', 'instagram & youtube', 'instagram and youtube', 'cr.both')
    or btrim(platform) in ('Instagram और YouTube दोनों', 'दोनों', 'Instagram ਅਤੇ YouTube ਦੋਵੇਂ', 'ਦੋਵੇਂ') then 'Both'
  when lower(btrim(platform)) in ('other', 'other platform', 'cr.otherplat')
    or btrim(platform) in ('कोई और प्लेटफॉर्म', 'अन्य प्लेटफॉर्म', 'ਹੋਰ ਪਲੇਟਫਾਰਮ') then 'Other'
  else platform
end
where platform is not null;

update public.creators
set category = case
  when lower(btrim(category)) = 'food & cafe' or btrim(category) in ('खाना और कैफे', 'ਖਾਣਾ ਅਤੇ ਕੈਫੇ') then 'Food & Cafe'
  when lower(btrim(category)) in ('fashion & lifestyle', 'fashion') or btrim(category) in ('फ़ैशन और लाइफस्टाइल', 'फ़ैशन', 'ਫੈਸ਼ਨ ਅਤੇ ਲਾਈਫਸਟਾਈਲ', 'ਫੈਸ਼ਨ') then 'Fashion & Lifestyle'
  when lower(btrim(category)) = 'memes & comedy' or btrim(category) in ('मीम और कॉमेडी', 'ਮੀਮ ਅਤੇ ਕਾਮੇਡੀ') then 'Memes & Comedy'
  when lower(btrim(category)) in ('education & motivation', 'education') or btrim(category) in ('एजुकेशन और प्रेरणा', 'एजुकेशन', 'ਐਜੂਕੇਸ਼ਨ ਅਤੇ ਪ੍ਰੇਰਣਾ', 'ਐਜੂਕੇਸ਼ਨ') then 'Education & Motivation'
  when lower(btrim(category)) = 'tech & apps' or btrim(category) in ('टेक और ऐप', 'ਟੈਕ ਅਤੇ ਐਪ') then 'Tech & Apps'
  when lower(btrim(category)) in ('travel & local', 'travel') or btrim(category) in ('ट्रैवल और लोकल', 'ट्रैवल', 'ਟ੍ਰੈਵਲ ਅਤੇ ਲੋਕਲ', 'ਟ੍ਰੈਵਲ') then 'Travel & Local'
  when lower(btrim(category)) in ('fitness & health', 'health') or btrim(category) in ('फिटनेस और सेहत', 'सेहत', 'ਫਿਟਨੈਸ ਅਤੇ ਸਿਹਤ', 'ਸਿਹਤ') then 'Fitness & Health'
  when lower(btrim(category)) in ('beauty & skincare', 'beauty') or btrim(category) in ('ब्यूटी और स्किनकेयर', 'ब्यूटी', 'ਬਿਊਟੀ ਅਤੇ ਸਕਿਨਕੇਅਰ', 'ਬਿਊਟੀ') then 'Beauty & Skincare'
  when lower(btrim(category)) in ('finance & business', 'money') or btrim(category) in ('फाइनेंस और बिज़नेस', 'पैसे', 'ਫਾਈਨੈਂਸ ਅਤੇ ਕਾਰੋਬਾਰ', 'ਪੈਸੇ') then 'Finance & Business'
  when lower(btrim(category)) = 'music & entertainment' or btrim(category) in ('म्यूज़िक और मनोरंजन', 'ਮਿਊਜ਼ਿਕ ਅਤੇ ਮਨੋਰੰਜਨ') then 'Music & Entertainment'
  when lower(btrim(category)) = 'punjabi culture' or btrim(category) in ('पंजाबी संस्कृति', 'ਪੰਜਾਬੀ ਸੱਭਿਆਚਾਰ') then 'Punjabi Culture'
  when lower(btrim(category)) in ('other', 'local services', 'home', 'events') or btrim(category) in ('अन्य', 'ਹੋਰ', 'लोकल सर्विस', 'ਲੋਕਲ ਸਰਵਿਸ', 'घर', 'ਘਰ', 'इवेंट', 'ਇਵੈਂਟ') then 'Other'
  else category
end
where category is not null;

update public.campaigns
set category = case
  when lower(btrim(category)) = 'food & cafe' or btrim(category) in ('खाना और कैफे', 'ਖਾਣਾ ਅਤੇ ਕੈਫੇ') then 'Food & Cafe'
  when lower(btrim(category)) in ('fashion & lifestyle', 'fashion') or btrim(category) in ('फ़ैशन और लाइफस्टाइल', 'फ़ैशन', 'ਫੈਸ਼ਨ ਅਤੇ ਲਾਈਫਸਟਾਈਲ', 'ਫੈਸ਼ਨ') then 'Fashion & Lifestyle'
  when lower(btrim(category)) = 'memes & comedy' or btrim(category) in ('मीम और कॉमेडी', 'ਮੀਮ ਅਤੇ ਕਾਮੇਡੀ') then 'Memes & Comedy'
  when lower(btrim(category)) in ('education & motivation', 'education') or btrim(category) in ('एजुकेशन और प्रेरणा', 'एजुकेशन', 'ਐਜੂਕੇਸ਼ਨ ਅਤੇ ਪ੍ਰੇਰਣਾ', 'ਐਜੂਕੇਸ਼ਨ') then 'Education & Motivation'
  when lower(btrim(category)) = 'tech & apps' or btrim(category) in ('टेक और ऐप', 'ਟੈਕ ਅਤੇ ਐਪ') then 'Tech & Apps'
  when lower(btrim(category)) in ('travel & local', 'travel') or btrim(category) in ('ट्रैवल और लोकल', 'ट्रैवल', 'ਟ੍ਰੈਵਲ ਅਤੇ ਲੋਕਲ', 'ਟ੍ਰੈਵਲ') then 'Travel & Local'
  when lower(btrim(category)) in ('fitness & health', 'health') or btrim(category) in ('फिटनेस और सेहत', 'सेहत', 'ਫਿਟਨੈਸ ਅਤੇ ਸਿਹਤ', 'ਸਿਹਤ') then 'Fitness & Health'
  when lower(btrim(category)) in ('beauty & skincare', 'beauty') or btrim(category) in ('ब्यूटी और स्किनकेयर', 'ब्यूटी', 'ਬਿਊਟੀ ਅਤੇ ਸਕਿਨਕੇਅਰ', 'ਬਿਊਟੀ') then 'Beauty & Skincare'
  when lower(btrim(category)) in ('finance & business', 'money') or btrim(category) in ('फाइनेंस और बिज़नेस', 'पैसे', 'ਫਾਈਨੈਂਸ ਅਤੇ ਕਾਰੋਬਾਰ', 'ਪੈਸੇ') then 'Finance & Business'
  when lower(btrim(category)) = 'music & entertainment' or btrim(category) in ('म्यूज़िक और मनोरंजन', 'ਮਿਊਜ਼ਿਕ ਅਤੇ ਮਨੋਰੰਜਨ') then 'Music & Entertainment'
  when lower(btrim(category)) = 'punjabi culture' or btrim(category) in ('पंजाबी संस्कृति', 'ਪੰਜਾਬੀ ਸੱਭਿਆਚਾਰ') then 'Punjabi Culture'
  when lower(btrim(category)) in ('other', 'local services', 'home', 'events') or btrim(category) in ('अन्य', 'ਹੋਰ', 'लोकल सर्विस', 'ਲੋਕਲ ਸਰਵਿਸ', 'घर', 'ਘਰ', 'इवेंट', 'ਇਵੈਂਟ') then 'Other'
  else category
end
where category is not null;

update public.campaigns
set language = case
  when lower(btrim(language)) = 'english' or btrim(language) in ('अंग्रेज़ी', 'ਅੰਗਰੇਜ਼ੀ') then 'English'
  when lower(btrim(language)) = 'hindi' or btrim(language) in ('हिन्दी', 'ਹਿੰਦੀ') then 'Hindi'
  when lower(btrim(language)) = 'punjabi' or btrim(language) in ('पंजाबी', 'ਪੰਜਾਬੀ') then 'Punjabi'
  when lower(btrim(language)) = 'hinglish' or btrim(language) in ('हिंग्लिश', 'ਹਿੰਗਲਿਸ਼') then 'Hinglish'
  when lower(btrim(language)) = 'bengali' or btrim(language) in ('बंगाली', 'ਬੰਗਾਲੀ') then 'Bengali'
  when lower(btrim(language)) = 'marathi' or btrim(language) in ('मराठी', 'ਮਰਾਠੀ') then 'Marathi'
  when lower(btrim(language)) = 'tamil' or btrim(language) in ('तमिल', 'ਤਮਿਲ') then 'Tamil'
  when lower(btrim(language)) = 'telugu' or btrim(language) in ('तेलुगु', 'ਤੇਲਗੂ') then 'Telugu'
  else language
end
where language is not null;

update public.campaigns
set format = case
  when lower(btrim(format)) = 'story' or btrim(format) in ('स्टोरी', 'ਸਟੋਰੀ') then 'Story'
  when lower(btrim(format)) = 'reel' or btrim(format) in ('रील', 'ਰੀਲ') then 'Reel'
  when lower(btrim(format)) = 'post' or btrim(format) in ('पोस्ट', 'ਪੋਸਟ') then 'Post'
  when lower(btrim(format)) = 'ugc video' or btrim(format) in ('UGC वीडियो', 'UGC ਵੀਡੀਓ') then 'UGC Video'
  when lower(btrim(format)) in ('youtube shorts', 'youtube short') or btrim(format) in ('YouTube शॉर्ट', 'YouTube शॉर्ट्स', 'YouTube ਸ਼ਾਰਟ', 'YouTube ਸ਼ਾਰਟਸ') then 'YouTube Shorts'
  when lower(btrim(format)) = 'youtube video' or btrim(format) in ('YouTube वीडियो', 'YouTube ਵੀਡੀਓ') then 'YouTube Video'
  else format
end
where format is not null;

update public.campaigns
set promotion_type = case
  when lower(btrim(promotion_type)) = 'local business' or btrim(promotion_type) in ('लोकल बिज़नेस', 'ਲੋਕਲ ਕਾਰੋਬਾਰ') then 'Local Business'
  when lower(btrim(promotion_type)) = 'app' or btrim(promotion_type) in ('ऐप', 'ਐਪ') then 'App'
  when lower(btrim(promotion_type)) = 'website' or btrim(promotion_type) in ('वेबसाइट', 'ਵੈੱਬਸਾਈਟ') then 'Website'
  when lower(btrim(promotion_type)) = 'product' or btrim(promotion_type) in ('प्रोडक्ट', 'ਪ੍ਰੋਡਕਟ') then 'Product'
  when lower(btrim(promotion_type)) = 'creator / ugc' or btrim(promotion_type) in ('क्रिएटर / UGC', 'ਕ੍ਰਿਏਟਰ / UGC') then 'Creator / UGC'
  when lower(btrim(promotion_type)) = 'event' or btrim(promotion_type) in ('इवेंट', 'ਇਵੈਂਟ') then 'Event'
  else promotion_type
end
where promotion_type is not null;

with normalized as (
  select c.id,
         string_agg(
           case
             when lower(btrim(part)) = 'english' or btrim(part) in ('अंग्रेज़ी', 'ਅੰਗਰੇਜ਼ੀ') then 'English'
             when lower(btrim(part)) = 'hindi' or btrim(part) in ('हिन्दी', 'ਹਿੰਦੀ') then 'Hindi'
             when lower(btrim(part)) = 'punjabi' or btrim(part) in ('पंजाबी', 'ਪੰਜਾਬੀ') then 'Punjabi'
             when lower(btrim(part)) = 'hinglish' or btrim(part) in ('हिंग्लिश', 'ਹਿੰਗਲਿਸ਼') then 'Hinglish'
             when lower(btrim(part)) = 'bengali' or btrim(part) in ('बंगाली', 'ਬੰਗਾਲੀ') then 'Bengali'
             when lower(btrim(part)) = 'marathi' or btrim(part) in ('मराठी', 'ਮਰਾਠੀ') then 'Marathi'
             when lower(btrim(part)) = 'tamil' or btrim(part) in ('तमिल', 'ਤਮਿਲ') then 'Tamil'
             when lower(btrim(part)) = 'telugu' or btrim(part) in ('तेलुगु', 'ਤੇਲਗੂ') then 'Telugu'
             else btrim(part)
           end, ', ' order by ord
         ) as canonical
  from public.creators c
  cross join lateral regexp_split_to_table(coalesce(c.languages, ''), '\s*,\s*') with ordinality as items(part, ord)
  where c.languages is not null and btrim(c.languages) <> ''
  group by c.id
)
update public.creators c
set languages = n.canonical
from normalized n
where c.id = n.id and c.languages is distinct from n.canonical;

with normalized as (
  select c.id,
         string_agg(
           case
             when lower(btrim(part)) = 'story' or btrim(part) in ('स्टोरी', 'ਸਟੋਰੀ') then 'Story'
             when lower(btrim(part)) = 'reel' or btrim(part) in ('रील', 'ਰੀਲ') then 'Reel'
             when lower(btrim(part)) = 'post' or btrim(part) in ('पोस्ट', 'ਪੋਸਟ') then 'Post'
             when lower(btrim(part)) = 'ugc video' or btrim(part) in ('UGC वीडियो', 'UGC ਵੀਡੀਓ') then 'UGC Video'
             when lower(btrim(part)) in ('youtube shorts', 'youtube short') or btrim(part) in ('YouTube शॉर्ट', 'YouTube शॉर्ट्स', 'YouTube ਸ਼ਾਰਟ', 'YouTube ਸ਼ਾਰਟਸ') then 'YouTube Shorts'
             when lower(btrim(part)) = 'youtube video' or btrim(part) in ('YouTube वीडियो', 'YouTube ਵੀਡੀਓ') then 'YouTube Video'
             else btrim(part)
           end, ', ' order by ord
         ) as canonical
  from public.creators c
  cross join lateral regexp_split_to_table(coalesce(c.content_types, ''), '\s*,\s*') with ordinality as items(part, ord)
  where c.content_types is not null and btrim(c.content_types) <> ''
  group by c.id
)
update public.creators c
set content_types = n.canonical
from normalized n
where c.id = n.id and c.content_types is distinct from n.canonical;

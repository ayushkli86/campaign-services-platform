import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Language = "en" | "ne";
const STORAGE_KEY = "campaign-services-language";
const textOriginals = new WeakMap<Text, { source: string; translated: string }>();
const attributeOriginals = new WeakMap<Element, Map<string, { source: string; translated: string }>>();
const translatedElements = new WeakSet<Element>();

// Shared interface vocabulary. Exact phrases are preferred; individual terms
// provide useful coverage for dynamic labels and content loaded after navigation.
const phrases: Record<string, string> = {
  "Skip to main content": "मुख्य सामग्रीमा जानुहोस्",
  "Get started": "सुरु गर्नुहोस्",
  "Sign in": "साइन इन",
  "Sign out": "साइन आउट",
  "Back to top": "माथि जानुहोस्",
  "Main navigation": "मुख्य नेभिगेसन",
  "Mobile navigation": "मोबाइल नेभिगेसन",
  "You're all caught up": "तपाईं सबै अपडेटसँग अद्यावधिक हुनुहुन्छ",
  "New updates will appear here.": "नयाँ अपडेटहरू यहाँ देखिनेछन्।",
  "View all notifications": "सबै सूचनाहरू हेर्नुहोस्",
  "All read": "सबै पढियो",
  "unread": "नपढिएको",
  "Loading page": "पृष्ठ लोड हुँदैछ",
  "Loading page content…": "पृष्ठको सामग्री लोड हुँदैछ…",
  "This page does not exist.": "यो पृष्ठ उपलब्ध छैन।",
  "Return to dashboard": "ड्यासबोर्डमा फर्कनुहोस्",
  "The address may be incorrect, or this page may have moved. Your workspace data is unchanged.": "ठेगाना गलत हुन सक्छ वा यो पृष्ठ सारिएको हुन सक्छ। तपाईंको कार्यस्थलको डाटा सुरक्षित छ।",
  "Digital services, delivered with care.": "डिजिटल सेवाहरू, जिम्मेवारीका साथ।",
  "Creative operations": "रचनात्मक सेवा व्यवस्थापन",
  "Client portal": "ग्राहक पोर्टल",
  "Operations center": "सञ्चालन केन्द्र",
  "Request a service": "सेवा अनुरोध गर्नुहोस्",
  "Services & files": "सेवा र फाइलहरू",
  "Contact messages": "सम्पर्क सन्देशहरू",
  "Service queues": "सेवा कार्यसूची",
  "SMS queue": "एसएमएस कार्यसूची",
  "Content management": "सामग्री व्यवस्थापन",
  "Create account": "खाता सिर्जना गर्नुहोस्",
  "Forgot password?": "पासवर्ड बिर्सनुभयो?",
  "Reset password": "पासवर्ड रिसेट गर्नुहोस्",
  "Verify email": "इमेल प्रमाणित गर्नुहोस्",
  "No results found": "कुनै नतिजा भेटिएन",
  "Something went wrong": "केही समस्या भयो",
  "Please try again": "कृपया फेरि प्रयास गर्नुहोस्",
  "View all": "सबै हेर्नुहोस्",
  "Digital services, delivered with care": "डिजिटल सेवाहरू, जिम्मेवारीका साथ प्रदान गरिन्छ।",
  "Use the contact form to reach the team.": "टोलीसँग सम्पर्क गर्न सम्पर्क फाराम प्रयोग गर्नुहोस्।",
  "Request failed": "अनुरोध असफल भयो।",
  "This page wandered off": "यो पृष्ठ भेटिएन।",
  "News and updates": "समाचार तथा अद्यावधिकहरू",
  "Work that moves campaigns forward": "अभियानलाई अगाडि बढाउने काम",
  "One team for campaigns, content and creative production. Get the right people, a clear plan and a dependable path from first brief to final delivery.": "अभियान, सामग्री र सिर्जनात्मक उत्पादनका लागि एउटै टोली। सही व्यक्ति, स्पष्ट योजना र पहिलो विवरणदेखि अन्तिम डेलिभरीसम्म भरपर्दो प्रक्रिया पाउनुहोस्।",
  "Explore our services": "हाम्रा सेवाहरू हेर्नुहोस्",
  "Production": "उत्पादन",
  "Creative": "सिर्जनात्मक",
  "Project workspace": "परियोजना कार्यस्थल",
  "On track": "योजनाअनुसार अघि बढ्दै",
  "Brief, proposal, progress and delivery. All in one place.": "विवरण, प्रस्ताव, प्रगति र डेलिभरी। सबै एउटै ठाउँमा।",
  "One connected team": "एकीकृत टोली",
  "Campaign, content and creative": "अभियान, सामग्री र सिर्जनात्मक सेवा",
  "Clear approvals": "स्पष्ट स्वीकृति प्रक्रिया",
  "You stay in control at every step": "हरेक चरणमा नियन्त्रण तपाईंकै हातमा",
  "Organised delivery": "व्यवस्थित डेलिभरी",
  "Files and progress in one portal": "फाइल र प्रगति एउटै पोर्टलमा",
  "Explore our creative and communication services. Each service has its own request flow, so your requirements reach the right team.": "हाम्रा सिर्जनात्मक र सञ्चार सेवाहरू हेर्नुहोस्। प्रत्येक सेवाको छुट्टै अनुरोध प्रक्रिया छ, जसले तपाईंको आवश्यकता सही टोलीसम्म पुर्‍याउँछ।",
  "View all services": "सबै सेवाहरू हेर्नुहोस्",
  "Platforms and tools": "प्लेटफर्म र उपकरणहरू",
  "Explore service": "सेवा हेर्नुहोस्",
  "A better way to get it done": "काम सम्पन्न गर्ने अझ राम्रो तरिका",
  "Less chasing. More progress.": "कम झन्झट। बढी प्रगति।",
  "No scattered conversations or mystery handoffs. Your project follows a simple, visible process from the first request to the final files.": "छरिएका कुराकानी वा अस्पष्ट जिम्मेवारी हस्तान्तरण हुँदैन। तपाईंको परियोजना पहिलो अनुरोधदेखि अन्तिम फाइलसम्म सरल र पारदर्शी प्रक्रियाबाट अघि बढ्छ।",
  "Access your client portal": "आफ्नो ग्राहक पोर्टल खोल्नुहोस्",
  "Tell us the goal": "आफ्नो उद्देश्य बताउनुहोस्",
  "Share your brief, audience, files and timeline.": "आफ्नो विवरण, लक्षित समूह, फाइल र समयसीमा साझा गर्नुहोस्।",
  "Get a clear plan": "स्पष्ट योजना प्राप्त गर्नुहोस्",
  "We review the scope and send a proposal for approval.": "हामी कामको दायरा समीक्षा गरी स्वीकृतिका लागि प्रस्ताव पठाउँछौँ।",
  "Track the work": "कामको प्रगति हेर्नुहोस्",
  "Keep messages, files and progress together in your portal.": "सन्देश, फाइल र प्रगतिलाई आफ्नो पोर्टलमा एउटै ठाउँमा राख्नुहोस्।",
  "Approve delivery": "डेलिभरी स्वीकृत गर्नुहोस्",
  "Review the finished work and access your deliverables.": "सम्पन्न काम समीक्षा गर्नुहोस् र आफ्ना अन्तिम सामग्री प्राप्त गर्नुहोस्।",
  "Selected work": "छानिएका कामहरू",
  "Ideas made visible.": "विचारलाई दृश्य रूप दिइएको छ।",
  "A closer look at published projects across campaign communication, content and creative production.": "अभियान सञ्चार, सामग्री र सिर्जनात्मक उत्पादनसम्बन्धी प्रकाशित परियोजनाहरूलाई नजिकबाट हेर्नुहोस्।",
  "Explore all projects": "सबै परियोजनाहरू हेर्नुहोस्",
  "Portfolio coming soon": "पोर्टफोलियो चाँडै आउँदैछ",
  "Approved project showcases will appear here.": "स्वीकृत परियोजनाका नमुनाहरू यहाँ देखिनेछन्।",
  "Newsroom": "समाचार कक्ष",
  "From the team.": "हाम्रो टोलीबाट।",
  "All updates": "सबै अद्यावधिकहरू",
  "No updates published": "कुनै अद्यावधिक प्रकाशित छैन",
  "News and announcements will appear here.": "समाचार र सूचनाहरू यहाँ देखिनेछन्।",
  "Announcement": "सूचना",
  "Contact our team": "हाम्रो टोलीसँग सम्पर्क गर्नुहोस्",
  "Send an enquiry": "सोधपुछ पठाउनुहोस्",
  "How can we help?": "हामी तपाईंलाई कसरी सहयोग गर्न सक्छौँ?",
  "All fields are required. We’ll route your message to the team.": "सबै विवरण भर्नुहोस्। तपाईंको सन्देश सम्बन्धित टोलीसम्म पुर्‍याइनेछ।",
  "Contact form": "सम्पर्क फाराम",
  "Message sent": "सन्देश पठाइयो",
  "Send another message": "अर्को सन्देश पठाउनुहोस्",
  "Your message is recorded in the platform and made available to authorised administrators.": "तपाईंको सन्देश प्रणालीमा सुरक्षित गरिएको छ र अनुमति प्राप्त प्रशासकहरूले हेर्न सक्नेछन्।",
  "Sending…": "पठाइँदैछ…",
  "Get in touch": "सम्पर्क गर्नुहोस्",
  "A real conversation is a good place to start.": "कामको सुरुवात राम्रो कुराकानीबाट हुन्छ।",
  "Not published": "प्रकाशित गरिएको छैन",
  "Prefer to request a service?": "सेवा अनुरोध गर्न चाहनुहुन्छ?",
  "Sign in to submit a structured brief and manage the project in your portal.": "विस्तृत अनुरोध पेश गर्न र आफ्नो पोर्टलबाट परियोजना व्यवस्थापन गर्न साइन इन गर्नुहोस्।",
  "Open client portal": "ग्राहक पोर्टल खोल्नुहोस्",
  "From message to next step.": "सन्देशदेखि अर्को चरणसम्म।",
  "Request a quotation": "मूल्य प्रस्ताव माग्नुहोस्",
  "No surprise checkout": "भुक्तानी गर्दा कुनै अप्रत्याशित शुल्क लाग्दैन",
  "No automatic project start": "परियोजना स्वतः सुरु हुँदैन",
  "Your quotation": "तपाईंको मूल्य प्रस्ताव",
  "Know what you approve": "स्वीकृति दिनुअघि सबै कुरा स्पष्ट बुझ्नुहोस्",
  "Awaiting your approval": "तपाईंको स्वीकृतिको प्रतीक्षामा",
  "How it works": "यसले कसरी काम गर्छ",
  "Three steps from brief to approval": "अनुरोधदेखि स्वीकृतिसम्मका तीन चरण",
  "You stay in control of the scope, the price and when work begins.": "कामको दायरा, मूल्य र काम सुरु हुने समय तपाईंको नियन्त्रणमा रहन्छ।",
  "What shapes your quote": "मूल्य प्रस्ताव कसरी तय हुन्छ",
  "Built around your brief, not a generic package.": "सामान्य प्याकेजमा होइन, तपाईंको आवश्यकताअनुसार तयार गरिन्छ।",
  "Currency and invoicing": "मुद्रा र बिलिङ",
  "Know what you are approving.": "तपाईंले के स्वीकृत गर्दै हुनुहुन्छ भन्ने स्पष्ट बुझ्नुहोस्।",
  "Quotation currency": "मूल्य प्रस्तावको मुद्रा",
  "The accepted quotation and corresponding invoice record the amount due for your project.": "स्वीकृत मूल्य प्रस्ताव र सम्बन्धित बिलमा तपाईंको परियोजनाको भुक्तानी रकम उल्लेख हुन्छ।",
  "Start a service request": "सेवा अनुरोध सुरु गर्नुहोस्",
  "Good to know": "जान्नैपर्ने कुरा",
  "Pricing questions, answered.": "मूल्यसम्बन्धी प्रश्नका जवाफ।",
  "Talk to our team": "हाम्रो टोलीसँग कुरा गर्नुहोस्",
  "Need to discuss a project first?": "पहिले परियोजनाबारे छलफल गर्न चाहनुहुन्छ?",
  "The work": "हाम्रो काम",
  "Selected projects": "छानिएका परियोजनाहरू",
  "All work": "सबै कामहरू",
  "Featured project": "विशेष परियोजना",
  "Explore project details": "परियोजनाको विवरण हेर्नुहोस्",
  "View project": "परियोजना हेर्नुहोस्",
  "No projects in this category yet": "यस श्रेणीमा अहिलेसम्म कुनै परियोजना छैन",
  "Show all projects": "सबै परियोजनाहरू देखाउनुहोस्",
  "Back to portfolio": "पोर्टफोलियोमा फर्कनुहोस्",
  "Project overview": "परियोजनाको संक्षिप्त विवरण",
  "Project details": "परियोजनाको विवरण",
  "Filter projects by service": "सेवाअनुसार परियोजना छान्नुहोस्",
  "Published projects": "प्रकाशित परियोजनाहरू",
  "Creative · Communication · Digital": "सिर्जनात्मक · सञ्चार · डिजिटल",
  "About us": "हाम्रोबारे",
  "One connected workflow": "एकीकृत कार्यप्रक्रिया",
  "A clear path from the first request to the final approved file.": "पहिलो अनुरोधदेखि अन्तिम स्वीकृत फाइलसम्मको स्पष्ट प्रक्रिया।",
  "What guides us": "हामीलाई मार्गदर्शन गर्ने सिद्धान्त",
  "A better way to organise the work behind the message.": "सन्देशपछाडिको कामलाई व्यवस्थित गर्ने अझ राम्रो तरिका।",
  "Human review included": "टोलीद्वारा समीक्षा गरिने",
  "Every request is reviewed by the team before work begins.": "काम सुरु हुनुअघि प्रत्येक अनुरोध टोलीले समीक्षा गर्छ।",
  "Your client portal": "तपाईंको ग्राहक पोर्टल",
  "Everything in one place.": "सबै कुरा एउटै ठाउँमा।",
  "Who we are": "हामी को हौँ",
  "Business details": "व्यावसायिक विवरण",
  "Our services": "हाम्रा सेवाहरू",
  "The right support for every brief": "हरेक आवश्यकताका लागि उपयुक्त सहयोग",
  "Creative services": "सिर्जनात्मक सेवाहरू",
  "for every brief.": "हरेक आवश्यकताका लागि।",
  "How pricing works": "मूल्य कसरी निर्धारण हुन्छ",
  "Tools we use": "हामीले प्रयोग गर्ने उपकरणहरू",
  "Ask a question": "प्रश्न सोध्नुहोस्",
  "View portfolio": "पोर्टफोलियो हेर्नुहोस्",
  "Not sure which service fits?": "कुन सेवा उपयुक्त हुन्छ भन्ने निश्चित हुनुहुन्न?",
  "Service not found": "सेवा फेला परेन",
  "How to request this service": "यो सेवा कसरी अनुरोध गर्ने",
  "Explore other services": "अन्य सेवाहरू हेर्नुहोस्",
  "Back to services": "सेवाहरूमा फर्कनुहोस्",
  "News and": "समाचार तथा",
  "updates.": "जानकारीहरू।",
  "Latest": "नवीनतम",
  "Questions about an update? Contact us": "कुनै जानकारीबारे प्रश्न छ? हामीलाई सम्पर्क गर्नुहोस्।",
  "No announcements yet": "अहिलेसम्म कुनै सूचना छैन",
  "Start a conversation": "कुराकानी सुरु गर्नुहोस्",
  "Updates, announcements and useful notes from the people behind the work.": "हाम्रो टोलीबाट कामसम्बन्धी जानकारी, सूचना र उपयोगी सन्देशहरू।",
  "Browse all updates": "सबै जानकारी हेर्नुहोस्",
  "Back to website": "वेबसाइटमा फर्कनुहोस्",
  "Checking your session…": "तपाईंको सत्र जाँच हुँदैछ…",
  "Continue": "जारी राख्नुहोस्",
  "New here?": "यहाँ नयाँ हुनुहुन्छ?",
  "Create a client account": "ग्राहक खाता खोल्नुहोस्",
  "Already have an account?": "पहिले नै खाता छ?",
  "Request reset link": "पासवर्ड रिसेट गर्ने लिङ्क माग्नुहोस्",
  "Update password": "पासवर्ड परिवर्तन गर्नुहोस्",
  "Back to sign in": "साइन इनमा फर्कनुहोस्",
  "Request a password reset?": "पासवर्ड रिसेट गर्न चाहनुहुन्छ?",
  "Request a verification token?": "प्रमाणीकरण कोड माग्नुहुन्छ?",
  "Enter your password": "आफ्नो पासवर्ड लेख्नुहोस्",
  "Your name": "तपाईंको नाम",
  "Create a strong password": "बलियो पासवर्ड बनाउनुहोस्",
  "Preparing sign-in form": "साइन इन फाराम तयार हुँदैछ",
  "Welcome back": "पुनः स्वागत छ",
  "Create your account": "आफ्नो खाता खोल्नुहोस्",
  "One place for every request": "सबै अनुरोधका लागि एउटै स्थान",
  "Sign in. See status.": "साइन इन गर्नुहोस्। अवस्था हेर्नुहोस्।",
  "Get work done.": "काम सम्पन्न गर्नुहोस्।",
  "Secure access": "सुरक्षित पहुँच",
  "Account access": "खाता पहुँच",
  "Your details stay private": "तपाईंका विवरण गोप्य राखिन्छन्",
  "Encrypted access": "इन्क्रिप्ट गरिएको सुरक्षित पहुँच",
  "Error 404": "त्रुटि ४०४",
  "Back to homepage": "गृहपृष्ठमा फर्कनुहोस्",
  "Open workspace": "कार्यस्थल खोल्नुहोस्",
  "Search pages…": "पृष्ठहरू खोज्नुहोस्…",
  "Recent notifications": "हालैका सूचनाहरू",
  "Open navigation": "नेभिगेसन खोल्नुहोस्",
  "Dismiss notification": "सूचना हटाउनुहोस्",
  "Notification preferences": "सूचना प्राथमिकताहरू",
  "Choose which updates reach your inbox and devices.": "कुन जानकारी तपाईंको इनबक्स र उपकरणमा आउने हो छान्नुहोस्।",
  "Save preferences": "प्राथमिकताहरू सुरक्षित गर्नुहोस्",
  "Loading preferences…": "प्राथमिकताहरू लोड हुँदैछन्…",
  "In-app inbox": "एपभित्रको इनबक्स",
  "Save alerts in your notification centre": "सूचनाहरू सूचना केन्द्रमा सुरक्षित गर्नुहोस्",
  "Phone push delivery": "फोनमा पुश सूचना",
  "Requires browser permission and an enabled device subscription": "यसका लागि ब्राउजर अनुमति र उपकरण सदस्यता सक्रिय हुनुपर्छ।",
  "Email updates": "इमेलमार्फत जानकारी",
  "Phone notifications": "फोनका सूचनाहरू",
  "Try again": "फेरि प्रयास गर्नुहोस्",
  "Some columns are hidden on smaller screens.": "सानो पर्दामा केही स्तम्भहरू लुकाइएका छन्।",
  "Records table": "रेकर्ड तालिका",
  "Close dialog": "संवाद बाकस बन्द गर्नुहोस्",
  "No audit logs": "अहिलेसम्म कुनै अडिट लग छैन",
  "No audit logs found": "कुनै अडिट लग भेटिएन",
  "Catalogue setup": "सेवा सूचीको सेटअप",
  "Set the category name, public description and display order.": "श्रेणीको नाम, सार्वजनिक विवरण र देखाउने क्रम तय गर्नुहोस्।",
  "Public catalogue": "सार्वजनिक सेवा सूची",
  "Service categories": "सेवा श्रेणीहरू",
  "Review active categories and adjust their display details.": "सक्रिय श्रेणीहरू समीक्षा गर्नुहोस् र तिनको प्रदर्शन विवरण मिलाउनुहोस्।",
  "No categories": "कुनै श्रेणी छैन",
  "Search this queue": "यो कार्यसूची खोज्नुहोस्",
  "This queue is empty": "यो कार्यसूची खाली छ",
  "No messages yet": "अहिलेसम्म कुनै सन्देश छैन",
  "No quotations yet": "अहिलेसम्म कुनै मूल्य प्रस्ताव छैन",
  "No invoices yet": "अहिलेसम्म कुनै बिल छैन",
  "No clients yet": "अहिलेसम्म कुनै ग्राहक छैन",
  "No projects found": "कुनै परियोजना भेटिएन",
  "No notifications yet": "अहिलेसम्म कुनै सूचना छैन",
  "Mark all as read": "सबै पढिएको चिन्ह लगाउनुहोस्",
  "Save changes": "परिवर्तनहरू सुरक्षित गर्नुहोस्",
  "Reset": "रिसेट गर्नुहोस्",
  "Project requests": "परियोजना अनुरोधहरू",
  "No requests yet.": "अहिलेसम्म कुनै अनुरोध छैन।",
  "Billing summary": "भुक्तानीको सारांश",
  "No invoices recorded.": "कुनै बिल अभिलेख गरिएको छैन।",
  "Request activity": "अनुरोध गतिविधि",
  "Client relationship": "ग्राहक सम्बन्ध",
  "Client activity": "ग्राहक गतिविधि",
  "Latest events": "पछिल्ला गतिविधिहरू",
  "Internal notes": "आन्तरिक टिप्पणीहरू",
  "Staff only. These notes are never sent to the client.": "कर्मचारीका लागि मात्र। यी टिप्पणीहरू ग्राहकलाई पठाइँदैनन्।",
  "Internal note (staff only)": "आन्तरिक टिप्पणी (कर्मचारीका लागि मात्र)",
  "Internal — client cannot see this": "आन्तरिक — ग्राहकले यो देख्न सक्दैन",
  "Internal note — not visible to client": "आन्तरिक टिप्पणी — ग्राहकलाई देखिँदैन",
  "Broadcast an alert": "सूचना प्रसारण गर्नुहोस्",
  "Recipients: active client accounts only. Staff accounts are excluded.": "प्राप्तकर्ता: सक्रिय ग्राहक खाताहरू मात्र। कर्मचारीका खाताहरू समावेश हुँदैनन्।",
  "Send alert to all clients": "सबै ग्राहकलाई सूचना पठाउनुहोस्",
  "Choose a project": "परियोजना छान्नुहोस्",
  "Select a project": "परियोजना छान्नुहोस्",
  "Write the update clients need to know…": "ग्राहकलाई जानकारी दिनुपर्ने कुरा लेख्नुहोस्…",
  "No messages found": "कुनै सन्देश भेटिएन",
  "Last 7 days": "पछिल्ला ७ दिन",
  "Last 30 days": "पछिल्ला ३० दिन",
  "Last 90 days": "पछिल्ला ९० दिन",
  "Reporting period": "प्रतिवेदन अवधि",
  "Loading charts…": "चार्टहरू लोड हुँदैछन्…",
  "Loading chart…": "चार्ट लोड हुँदैछ…",
  "Nothing is blocked.": "कुनै काम रोकिएको छैन।",
  "New requests and client replies will show up here.": "नयाँ अनुरोध र ग्राहकका जवाफ यहाँ देखिनेछन्।",
  "No requests yet": "अहिलेसम्म कुनै अनुरोध छैन",
  "No service data": "सेवासम्बन्धी तथ्याङ्क छैन",
  "No active staff": "कुनै कर्मचारी सक्रिय छैन",
  "Active team": "सक्रिय टोली",
  "Quick actions": "छिटो गर्न सकिने कामहरू",
  "Requests by status": "अवस्थाअनुसार अनुरोधहरू",
  "Requests by service": "सेवाअनुसार अनुरोधहरू",
  "Recent requests": "हालैका अनुरोधहरू",
  "Manage staff": "कर्मचारी व्यवस्थापन गर्नुहोस्",
  "Open projects": "चलिरहेका परियोजनाहरू",
  "Needs attention": "ध्यान दिनुपर्ने कामहरू",
  "All queues": "सबै कार्यसूचीहरू",
  "All services": "सबै सेवाहरू",
  "All statuses": "सबै अवस्थाहरू",
  "Filter by service": "सेवाअनुसार छान्नुहोस्",
  "Filter by status": "अवस्थाअनुसार छान्नुहोस्",
  "Assigned staff": "जिम्मेवारी पाएको कर्मचारी",
  "Project status": "परियोजनाको अवस्था",
  "Priority": "प्राथमिकता",
  "Deadline": "अन्तिम म्याद",
  "Back to projects": "परियोजनाहरूमा फर्कनुहोस्",
  "Submitted details": "पेश गरिएका विवरणहरू",
  "Open quotations": "मूल्य प्रस्तावहरू खोल्नुहोस्",
  "Write a message": "सन्देश लेख्नुहोस्",
  "Search projects": "परियोजनाहरू खोज्नुहोस्",
  "Finish this project?": "यो परियोजना सम्पन्न गर्ने हो?",
  "Record a refund?": "रकम फिर्ता अभिलेख गर्ने हो?",
  "Record this payment?": "यो भुक्तानी अभिलेख गर्ने हो?",
  "Send invoice email": "बिल इमेलबाट पठाउनुहोस्",
  "A branded Communication Portal email with a secure invoice link and payment instructions.": "सुरक्षित बिल लिङ्क र भुक्तानी निर्देशनसहित Communication Portal को ब्रान्डेड इमेल।",
  "Customer account email": "ग्राहक खाताको इमेल",
  "Hello, your invoice is ready. Please review the payment instructions in your portal.": "नमस्कार, तपाईंको बिल तयार छ। कृपया आफ्नो पोर्टलमा भुक्तानीसम्बन्धी निर्देशन हेर्नुहोस्।",
  "No publishing or ad launch is performed from this screen.": "यस पृष्ठबाट कुनै सामग्री प्रकाशित वा विज्ञापन सुरु गरिँदैन।",
  "Nothing is sent until an administrator approves a campaign.": "प्रशासकले अभियान स्वीकृत नगरेसम्म केही पनि पठाइँदैन।",
  "Test SMS": "एसएमएस परीक्षण गर्नुहोस्",
  "Send one message to your phone": "आफ्नो फोनमा एउटा सन्देश पठाउनुहोस्",
  "Cost calculator": "लागत गणना गर्ने उपकरण",
  "Estimate segments and NPR cost": "सन्देश खण्ड र नेपाली रुपैयाँमा लागत अनुमान गर्नुहोस्",
  "Review and manage bulk sends": "धेरै प्राप्तकर्तालाई पठाइने सन्देश समीक्षा र व्यवस्थापन गर्नुहोस्",
  "Test your SMS": "आफ्नो एसएमएस परीक्षण गर्नुहोस्",
  "Send a preview to your own phone before preparing a campaign.": "अभियान तयार गर्नुअघि आफ्नो फोनमा नमुना सन्देश पठाउनुहोस्।",
  "Your mobile number": "तपाईंको मोबाइल नम्बर",
  "Message text": "सन्देशको पाठ",
  "SMS cost calculator": "एसएमएस लागत गणक",
  "Check GSM or Nepali Unicode message length and the estimated price for one recipient.": "GSM वा नेपाली युनिकोड सन्देशको लम्बाइ र एक जना प्राप्तकर्ताको अनुमानित मूल्य जाँच्नुहोस्।",
  "Message to calculate": "लागत गणना गर्नुपर्ने सन्देश",
  "Provider status": "सेवा प्रदायकको अवस्था",
  "Checking…": "जाँच हुँदैछ…",
  "Connected · credit check succeeded": "जडान भयो · क्रेडिट जाँच सफल भयो",
  "Secrets are configured server-side and are never displayed here.": "गोप्य विवरणहरू सर्भरमा सुरक्षित राखिन्छन् र यहाँ देखाइँदैनन्।",
  "Recipients": "प्राप्तकर्ताहरू",
  "Import list": "सूची आयात गर्नुहोस्",
  "Reading file…": "फाइल पढिँदैछ…",
  "Add recipients from a file": "फाइलबाट प्राप्तकर्ताहरू थप्नुहोस्",
  "Manual reconciliation": "हातैले मिलान गर्नुहोस्",
  "Paste the provider-supplied report only. Nothing is invented by the interface.": "सेवा प्रदायकले दिएको प्रतिवेदन मात्र टाँस्नुहोस्। प्रणालीले आफैँ कुनै विवरण बनाउँदैन।",
  "Delivery confirmed": "सन्देश पुगेको पुष्टि भयो",
  "Partially delivered": "केही सन्देश मात्र पुगे",
  "Delivery failed": "सन्देश पठाउन असफल भयो",
  "Review reconciliation": "मिलान विवरण समीक्षा गर्नुहोस्",
  "Write the exact SMS you want to test…": "परीक्षण गर्न चाहेको एसएमएस जस्ताको तस्तै लेख्नुहोस्…",
  "Paste or type your SMS here…": "आफ्नो एसएमएस यहाँ टाँस्नुहोस् वा लेख्नुहोस्…",
  "Bulk SMS studio": "धेरै जनालाई एसएमएस पठाउने केन्द्र",
  "One-recipient estimate": "एक जना प्राप्तकर्ताको अनुमान",
  "No campaigns awaiting action": "कारबाहीको प्रतीक्षामा कुनै अभियान छैन",
  "Submitted SMS estimate": "पेश गरिएको एसएमएस अनुमान",
  "No recipient records": "प्राप्तकर्ताको कुनै अभिलेख छैन",
  "SMS gateway": "एसएमएस गेटवे",
  "Gateway IP or host": "गेटवेको आईपी वा होस्ट",
  "Save gateway settings": "गेटवे सेटिङ सुरक्षित गर्नुहोस्",
  "AakashSMS status": "AakashSMS को अवस्था",
  "Used for campaign credit checks and explicitly confirmed campaign submission.": "अभियानको क्रेडिट जाँच र स्पष्ट स्वीकृतिपछि अभियान पठाउन प्रयोग गरिन्छ।",
  "Checking provider status…": "सेवा प्रदायकको अवस्था जाँच हुँदैछ…",
  "Raw provider responses, tokens and credentials are not rendered here.": "सेवा प्रदायकका मूल जवाफ, टोकन र लगइन विवरण यहाँ देखाइँदैनन्।",
  "Open SMS queue": "एसएमएस कार्यसूची खोल्नुहोस्",
  "Transactional email": "कारोबारसम्बन्धी इमेल",
  "Published business profile": "प्रकाशित व्यावसायिक प्रोफाइल",
  "Edit settings": "सेटिङ सम्पादन गर्नुहोस्",
  "Gateway tokens are stored server-side and are never returned to the browser.": "गेटवे टोकन सर्भरमा सुरक्षित राखिन्छन् र ब्राउजरमा पठाइँदैनन्।",
  "Approve this deliverable?": "यो अन्तिम सामग्री स्वीकृत गर्ने हो?",
  "Approve this project?": "यो परियोजना स्वीकृत गर्ने हो?",
  "Choose a request": "अनुरोध छान्नुहोस्",
  "Line items": "विवरणका वस्तुहरू",
  "Add item": "वस्तु थप्नुहोस्",
  "Remove": "हटाउनुहोस्",
  "Issue quotation": "मूल्य प्रस्ताव जारी गर्नुहोस्",
  "Issue invoice": "बिल जारी गर्नुहोस्",
  "Record payment": "भुक्तानी अभिलेख गर्नुहोस्",
  "Create client": "ग्राहक सिर्जना गर्नुहोस्",
  "Create project": "परियोजना सिर्जना गर्नुहोस्",
  "Add internal note": "आन्तरिक टिप्पणी थप्नुहोस्",
  "Add note": "टिप्पणी थप्नुहोस्",
  "Internal note · request #": "आन्तरिक टिप्पणी · अनुरोध नं.",
  "Close overview": "सारांश बन्द गर्नुहोस्",
  "Total requests": "कुल अनुरोधहरू",
  "Recent conversations": "हालैका कुराकानीहरू",
  "No requests to summarize yet.": "सारांश तयार गर्न अहिलेसम्म कुनै अनुरोध छैन।",
  "No activity recorded yet.": "अहिलेसम्म कुनै गतिविधि अभिलेख गरिएको छैन।",
  "No files yet": "अहिलेसम्म कुनै फाइल छैन",
  "No matching files": "मिल्दो फाइल भेटिएन",
  "Clear search": "खोजी हटाउनुहोस्",
  "Search the catalogue": "सेवा सूची खोज्नुहोस्",
  "Request this service": "यो सेवा अनुरोध गर्नुहोस्",
  "Payment history": "भुक्तानी इतिहास",
  "No payments recorded": "कुनै भुक्तानी अभिलेख गरिएको छैन",
  "Replies go to your account email.": "जवाफ तपाईंको खाता इमेलमा पठाइनेछ।",
  "Open messages": "सन्देशहरू खोल्नुहोस्",
  "Check the project timeline for recent status updates.": "परियोजनाको पछिल्लो अवस्था हेर्न समयरेखा जाँच गर्नुहोस्।",
  "Include the request reference (for example #12) when relevant.": "आवश्यकताअनुसार अनुरोध नम्बर (जस्तै #१२) समावेश गर्नुहोस्।",
  "For billing questions, mention the invoice number.": "भुक्तानीसम्बन्धी प्रश्न गर्दा बिल नम्बर उल्लेख गर्नुहोस्।",
  "What is this about?": "यो के विषयमा हो?",
  "Describe your question…": "आफ्नो प्रश्नको विवरण लेख्नुहोस्…",
  "Send a support message": "सहयोगका लागि सन्देश पठाउनुहोस्",
  "Project-specific questions": "परियोजनासम्बन्धी प्रश्नहरू",
  "Before you write": "सन्देश लेख्नुअघि",
  "Request {publicId} submitted": "अनुरोध {publicId} पेश गरियो",
  "View request status": "अनुरोधको अवस्था हेर्नुहोस्",
  "Submitted for review · nothing sent or published automatically": "समीक्षाका लागि पेश गरियो · कुनै कुरा स्वतः पठाइएको वा प्रकाशित गरिएको छैन",
  "Files you upload are stored privately and shown only to the team handling your request.": "तपाईंले अपलोड गरेका फाइल गोप्य रूपमा सुरक्षित राखिन्छन् र तपाईंको अनुरोध हेर्ने टोलीलाई मात्र देखाइन्छ।",
  "Up to 50 files, 100 MB each.": "अधिकतम ५० वटा फाइल, प्रत्येक १०० एमबीसम्म।",
  "Submitting creates a request for review. No work starts until a quotation is accepted.": "पेश गरेपछि समीक्षा अनुरोध सिर्जना हुन्छ। मूल्य प्रस्ताव स्वीकृत नभएसम्म काम सुरु हुँदैन।",
  "Import recipient list": "प्राप्तकर्ताको सूची आयात गर्नुहोस्",
  "Validate recipients": "प्राप्तकर्ताको विवरण जाँच्नुहोस्",
  "Validate recipients to catch typos and duplicates.": "टाइप त्रुटि र दोहोरिएका नम्बर पत्ता लगाउन प्राप्तकर्ताको विवरण जाँच्नुहोस्।",
  "Keep the message within the intended SMS units.": "सन्देशलाई निर्धारित एसएमएस एकाइभित्र राख्नुहोस्।",
  "Approval is always required before sending.": "सन्देश पठाउनुअघि सधैँ स्वीकृति आवश्यक हुन्छ।",
  "Bulk SMS checklist": "धेरै जनालाई एसएमएस पठाउने जाँचसूची",
  "Request details": "अनुरोधको विवरण",
  "Campaign details": "अभियानको विवरण",
  "Validation result": "जाँचको नतिजा",
  "What happens next": "अब के हुन्छ?",
  "No services are published": "कुनै सेवा प्रकाशित गरिएको छैन",
  "No matching services": "मिल्दो सेवा भेटिएन",
  "No projects yet": "अहिलेसम्म कुनै परियोजना छैन",
  "No conversations yet.": "अहिलेसम्म कुनै कुराकानी छैन।",
  "Mark as read": "पढिएको चिन्ह लगाउनुहोस्",
  "View request": "अनुरोध हेर्नुहोस्",
  "Filter notifications": "सूचनाहरू छान्नुहोस्",
  "Unread": "नपढिएको",
  "Mark all notifications as read?": "सबै सूचनालाई पढिएको चिन्ह लगाउने हो?",
  "No further project details have been published.": "परियोजनाबारे थप विवरण प्रकाशित गरिएको छैन।",
  "Invalid project": "अमान्य परियोजना",
  "Status timeline": "अवस्थाको समयरेखा",
  "No revisions requested": "कुनै संशोधन अनुरोध गरिएको छैन",
  "No quotation yet": "अहिलेसम्म कुनै मूल्य प्रस्ताव छैन",
  "Overview": "सारांश",
  "Transactions": "कारोबारहरू",
  "Profile": "प्रोफाइल",
  "Contact details": "सम्पर्क विवरण",
  "Organization": "संस्था",
  "Email verification": "इमेल प्रमाणीकरण",
  "Request email verification": "इमेल प्रमाणीकरण अनुरोध गर्नुहोस्",
  "Member since": "सदस्य बनेको मिति",
  "Unsaved changes": "सुरक्षित नगरिएका परिवर्तनहरू",
  "Request a revision": "संशोधन अनुरोध गर्नुहोस्",
  "Your account is ready": "तपाईंको खाता तयार छ",
  "Your changes have been saved.": "तपाईंका परिवर्तनहरू सुरक्षित गरिएका छन्।",
  "We couldn't load this information.": "यो जानकारी लोड गर्न सकिएन।",
  "Could not load this information": "यो जानकारी लोड गर्न सकिएन।",
  "An unexpected error occurred. Please try again.": "अप्रत्याशित समस्या आयो। कृपया फेरि प्रयास गर्नुहोस्।",
  "No services are available right now.": "अहिले कुनै सेवा उपलब्ध छैन।",
  "No portfolio items are available yet.": "अहिलेसम्म पोर्टफोलियोमा कुनै सामग्री उपलब्ध छैन।",
  "There is nothing to show here yet.": "यहाँ देखाउनका लागि अहिलेसम्म केही छैन।",
  "Enter your name": "आफ्नो नाम लेख्नुहोस्",
  "Enter a valid email address": "मान्य इमेल ठेगाना लेख्नुहोस्",
  "Add a subject": "विषय लेख्नुहोस्",
  "Add a short message": "छोटो सन्देश लेख्नुहोस्",
  "Incorrect email or password": "इमेल वा पासवर्ड मिलेन",
  "Email already registered": "यो इमेल पहिले नै दर्ता गरिएको छ",
  "The page you're looking for could not be found.": "तपाईंले खोज्नुभएको पृष्ठ फेला परेन।",
  "Good campaigns start with clear communication.": "राम्रा अभियान स्पष्ट सञ्चारबाट सुरु हुन्छन्।",
  "Let's talk about your next campaign.": "तपाईंको आगामी अभियानबारे कुरा गरौँ।",
  "All rights reserved": "सर्वाधिकार सुरक्षित",
  "Make your next move matter.": "तपाईंको अर्को कदमलाई अर्थपूर्ण बनाउनुहोस्।",
  "Everything your campaign needs to move forward.": "तपाईंको अभियान अघि बढाउन आवश्यक सबै कुरा।",
  "Specialist services, coordinated around your brief. Choose one service or bring the whole project together.": "तपाईंको आवश्यकताअनुसार समन्वय गरिएका विशेषज्ञ सेवाहरू। एउटा सेवा छान्नुहोस् वा सम्पूर्ण परियोजना एउटै ठाउँबाट अघि बढाउनुहोस्।",
  "From first brief to final delivery, keep every campaign and creative project organised.": "पहिलो अनुरोधदेखि अन्तिम सामग्री हस्तान्तरणसम्म, हरेक अभियान र सिर्जनात्मक परियोजना व्यवस्थित राख्नुहोस्।",
  "Good ideas deserve great execution.": "राम्रा विचार उत्कृष्ट कार्यान्वयनका हकदार हुन्छन्।",
  "Reviewed before work begins": "काम सुरु हुनुअघि समीक्षा गरिन्छ",
  "Clear approval checkpoints": "स्वीकृतिका चरणहरू स्पष्ट छन्",
  "Your next campaign starts here": "तपाईंको अर्को अभियान यहाँबाट सुरु हुन्छ",
  "From idea to impact": "विचारदेखि प्रभावसम्म",
  "Clear project direction": "परियोजनाको स्पष्ट दिशा",
  "Make every detail move the story forward.": "हरेक विवरणले कथालाई अगाडि बढाउन मद्दत गरोस्।",
  "Clear direction": "स्पष्ट दिशा",
  "From brief to delivery": "अनुरोधदेखि सामग्री हस्तान्तरणसम्म",
  "One team": "एउटै टोली",
  "Connected expertise": "एकीकृत विशेषज्ञता",
  "A clear next step": "अर्को चरण स्पष्ट",
  "Made to move forward": "अगाडि बढ्नका लागि तयार",
  "Creative work. Clear process.": "सिर्जनात्मक काम। स्पष्ट प्रक्रिया।",
  "Campaigns · Content · Creative production": "अभियान · सामग्री · सिर्जनात्मक उत्पादन",
  "One clear place to follow progress": "प्रगति हेर्न एउटै स्पष्ट स्थान",
  "Ideas into action": "विचारलाई काममा रूपान्तरण",
  "The work behind the message": "सन्देशपछाडिको काम",
  "Scroll to explore": "हेर्न तल स्क्रोल गर्नुहोस्",
  "Start a project": "परियोजना सुरु गर्नुहोस्",
  "Explore": "हेर्नुहोस्",
  "Privacy policy": "गोपनीयता नीति",
  "On this page": "यस पृष्ठमा",
  "Questions?": "केही प्रश्न छन्?",
  "Published business email:": "प्रकाशित व्यावसायिक इमेल:",
  "Use the contact form": "सम्पर्क फाराम प्रयोग गर्नुहोस्",
  "Terms and conditions": "नियम तथा सर्तहरू",
  "Straightforward pricing": "सरल र स्पष्ट मूल्य निर्धारण",
  "Your next step": "तपाईंको अर्को कदम",
  "Have something worth making?": "साकार पार्न लायक कुनै योजना छ?",
  "Tell us what you are working towards. We’ll help shape the brief, agree the scope and get the right work moving.": "तपाईं के हासिल गर्न चाहनुहुन्छ हामीलाई बताउनुहोस्। हामी अनुरोध तयार गर्न, कामको दायरा तय गर्न र आवश्यक काम अघि बढाउन सहयोग गर्नेछौँ।",
  "Explore services": "सेवाहरू हेर्नुहोस्",
  "Contact us": "हामीलाई सम्पर्क गर्नुहोस्",
};

const words: Record<string, string> = {
  Home: "गृहपृष्ठ", Services: "सेवाहरू", Service: "सेवा", Portfolio: "पोर्टफोलियो",
  Announcements: "सूचनाहरू", Pricing: "मूल्य", About: "हाम्रोबारे", Contact: "सम्पर्क",
  Explore: "अन्वेषण", Website: "वेबसाइट", Dashboard: "ड्यासबोर्ड", Work: "काम",
  Workspace: "कार्यस्थल", "Client portal": "ग्राहक पोर्टल", "Operations center": "सञ्चालन केन्द्र",
  Projects: "परियोजनाहरू", Project: "परियोजना", Messages: "सन्देशहरू", Message: "सन्देश",
  Revisions: "संशोधनहरू", Workflows: "कार्यप्रवाह", Queues: "कार्यसूची", Queue: "कार्यसूची",
  "Service queues": "सेवा कार्यसूची", "SMS queue": "एसएमएस कार्यसूची", Clients: "ग्राहकहरू",
  Client: "ग्राहक", Staff: "कर्मचारी", People: "व्यक्तिहरू", Billing: "बिलिङ",
  Quotations: "कोटेशनहरू", Invoices: "बिलहरू", Invoice: "बिल", Payments: "भुक्तानीहरू",
  Reports: "प्रतिवेदनहरू", Content: "सामग्री", Deliverables: "डेलिभरेबलहरू",
  Notifications: "सूचनाहरू", Notification: "सूचना", Settings: "सेटिङहरू",
  Integrations: "एकीकरणहरू", Permissions: "अनुमतिहरू", "Audit logs": "अडिट लगहरू",
  "Contact messages": "सम्पर्क सन्देशहरू", "Follow-ups": "फलोअपहरू", "Payment history": "भुक्तानी इतिहास",
  Profile: "प्रोफाइल", Support: "सहायता", "Request a service": "सेवा अनुरोध गर्नुहोस्",
  "Services & files": "सेवा र फाइलहरू", Account: "खाता", System: "प्रणाली",
  Search: "खोज्नुहोस्", Filter: "फिल्टर", Apply: "लागू गर्नुहोस्", Reset: "रिसेट",
  Save: "सुरक्षित गर्नुहोस्", Cancel: "रद्द गर्नुहोस्", Close: "बन्द गर्नुहोस्",
  Edit: "सम्पादन", Delete: "मेटाउनुहोस्", Create: "सिर्जना गर्नुहोस्", Add: "थप्नुहोस्",
  Update: "अपडेट", Submit: "पेश गर्नुहोस्", Send: "पठाउनुहोस्", Upload: "अपलोड",
  Download: "डाउनलोड", View: "हेर्नुहोस्", Details: "विवरण", Status: "स्थिति",
  Actions: "कार्यहरू", Name: "नाम", Email: "इमेल", Phone: "फोन", Date: "मिति",
  Time: "समय", Amount: "रकम", Total: "जम्मा", Description: "विवरण",
  "No data": "डाटा छैन", "No results": "नतिजा भेटिएन", Loading: "लोड हुँदैछ",
  Error: "त्रुटि", Success: "सफल भयो", Pending: "बाँकी", Completed: "पूरा भयो",
  Working: "काम हुँदैछ", Queued: "लाइनमा छ", Finished: "सम्पन्न", Active: "सक्रिय",
  Inactive: "निष्क्रिय", Paid: "भुक्तानी भयो", Unpaid: "भुक्तानी बाँकी",
  Today: "आज", Yesterday: "हिजो", Tomorrow: "भोलि", Week: "हप्ता", Month: "महिना",
  Year: "वर्ष", All: "सबै", New: "नयाँ", Recent: "हालैका", "Get help": "सहायता लिनुहोस्",
  "Welcome back": "पुनः स्वागत छ", Password: "पासवर्ड", Remember: "सम्झनुहोस्",
  "Forgot password?": "पासवर्ड बिर्सनुभयो?", Register: "दर्ता गर्नुहोस्", Login: "लगइन",
  "Create account": "खाता सिर्जना गर्नुहोस्", "Get in touch": "सम्पर्क गर्नुहोस्",
  "Learn more": "थप जान्नुहोस्", "Read more": "थप पढ्नुहोस्", "View details": "विवरण हेर्नुहोस्",
  "Back": "पछाडि", Next: "अर्को", Previous: "अघिल्लो", Continue: "जारी राख्नुहोस्",
  "Choose language": "भाषा छान्नुहोस्", English: "अंग्रेजी", Nepali: "नेपाली",
  Overview: "अवलोकन", Activity: "गतिविधि", Analytics: "विश्लेषण", Campaigns: "अभियानहरू", Campaign: "अभियान",
  Audience: "लक्षित समूह", Recipients: "प्रापकहरू", Templates: "टेम्प्लेटहरू", Template: "टेम्प्लेट",
  Media: "मिडिया", Files: "फाइलहरू", File: "फाइल", Attachments: "संलग्नकहरू", Attachment: "संलग्नक",
  Categories: "श्रेणीहरू", Category: "श्रेणी", Priority: "प्राथमिकता", High: "उच्च", Medium: "मध्यम", Low: "न्यून",
  Urgent: "अत्यावश्यक", Draft: "मस्यौदा", Published: "प्रकाशित", Archived: "अभिलेख", Scheduled: "तालिकाबद्ध",
  Approved: "स्वीकृत", Rejected: "अस्वीकृत", Cancelled: "रद्द", Processing: "प्रक्रियामा", Failed: "असफल",
  Warning: "चेतावनी", Information: "जानकारी", Customer: "ग्राहक", User: "प्रयोगकर्ता", Users: "प्रयोगकर्ताहरू",
  Role: "भूमिका", Team: "टोली", Subject: "विषय", Title: "शीर्षक", Notes: "टिप्पणीहरू", Note: "टिप्पणी",
  Address: "ठेगाना", Location: "स्थान", Company: "कम्पनी", Organization: "संस्था", Price: "मूल्य", Cost: "लागत",
  Quantity: "परिमाण", Discount: "छुट", Tax: "कर", Currency: "मुद्रा", Method: "विधि", Reference: "सन्दर्भ",
  Transaction: "कारोबार", Receipt: "रसिद", Refund: "फिर्ता", Start: "सुरु", End: "अन्त्य", From: "देखि", To: "सम्म",
  Duration: "अवधि", Created: "सिर्जना भयो", Updated: "अपडेट भयो", "Last updated": "अन्तिम अपडेट",
  "Due date": "भुक्तानी मिति", "Issue date": "जारी मिति", "Select all": "सबै छान्नुहोस्",
  "Select date": "मिति छान्नुहोस्", "Choose file": "फाइल छान्नुहोस्", Optional: "वैकल्पिक", Required: "आवश्यक",
  "First name": "पहिलो नाम", "Last name": "थर", "Full name": "पूरा नाम", "Email address": "इमेल ठेगाना",
  "Phone number": "फोन नम्बर", "Confirm password": "पासवर्ड पुष्टि गर्नुहोस्", "Current password": "हालको पासवर्ड",
  "New password": "नयाँ पासवर्ड", "Send message": "सन्देश पठाउनुहोस्", "Send request": "अनुरोध पठाउनुहोस्",
  "Create project": "परियोजना सिर्जना गर्नुहोस्", "New project": "नयाँ परियोजना", "Project details": "परियोजना विवरण",
  "View project": "परियोजना हेर्नुहोस्", "Manage projects": "परियोजना व्यवस्थापन गर्नुहोस्",
  "No projects found": "कुनै परियोजना भेटिएन", "No clients found": "कुनै ग्राहक भेटिएन",
  "No messages found": "कुनै सन्देश भेटिएन", "No data available": "डाटा उपलब्ध छैन",
};

function translateText(value: string): string {
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return value;
  const exact = phrases[trimmed] ?? words[trimmed];
  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trailing = value.match(/\s*$/)?.[0] ?? "";
  if (exact) return `${leading}${exact}${trailing}`;

  // Translate known phrases and vocabulary inside longer UI strings too.
  // Longest phrases run first so e.g. "Request a service" wins over "Request".
  const dictionary = { ...words, ...phrases };
  const keys = Object.keys(dictionary).sort((a, b) => b.length - a.length);
  const normalizedDictionary = new Map(keys.map((key) => [key.toLocaleLowerCase(), dictionary[key]]));
  const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(^|[^\\p{L}\\p{N}_])(${keys.map(escapeRegExp).join("|")})(?=$|[^\\p{L}\\p{N}_])`,
    "giu",
  );
  const translated = value.replace(pattern, (_match, prefix: string, term: string) => {
    return `${prefix}${normalizedDictionary.get(term.toLocaleLowerCase()) ?? term}`;
  });
  return translated;
}

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void; t: (value: string) => string };
const LanguageContext = createContext<LanguageContextValue>({ language: "en", setLanguage: () => undefined, t: (value) => value });

function applyLanguage(root: ParentNode, language: Language, originals: WeakMap<Text, { source: string; translated: string }>, attributes: WeakMap<Element, Map<string, { source: string; translated: string }>>) {
  if (language === "en") {
    // Restore source strings recorded during the current page session.
    root.querySelectorAll("*").forEach((element) => {
      const saved = attributes.get(element);
      saved?.forEach(({ source, translated }, name) => {
        if (element.getAttribute(name) === translated) element.setAttribute(name, source);
      });
    });
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node as Text;
      const saved = originals.get(text);
      if (saved && text.nodeValue === saved.translated) text.nodeValue = saved.source;
    }
    root.querySelectorAll("[data-nepali-text]").forEach((element) => {
      if (translatedElements.has(element)) element.removeAttribute("data-nepali-text");
    });
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const text = node as Text;
    const parent = text.parentElement;
    if (!parent || parent.closest("script,style,textarea,code,pre,svg,[contenteditable='true'],[data-no-translate]")) continue;
    const current = text.nodeValue ?? "";
    const saved = originals.get(text);
    const source = saved && current === saved.translated ? saved.source : current;
    const translated = translateText(source);
    if (translated !== current) {
      originals.set(text, { source, translated });
      text.nodeValue = translated;
      if (/[\u0900-\u097F]/.test(translated)) {
        parent.setAttribute("data-nepali-text", "true");
        translatedElements.add(parent);
      }
    } else if (!saved) originals.set(text, { source, translated });
  }
  root.querySelectorAll("input[placeholder],textarea[placeholder],[title],[aria-label]").forEach((element) => {
    if (element.closest("[contenteditable='true'],[data-no-translate]")) return;
    const saved = attributes.get(element) ?? new Map<string, { source: string; translated: string }>();
    ["placeholder", "title", "aria-label"].forEach((name) => {
      const current = element.getAttribute(name);
      if (current === null) return;
      const previous = saved.get(name);
      const source = previous && current === previous.translated ? previous.source : current;
      const translated = translateText(source);
      saved.set(name, { source, translated });
      if (translated !== current) element.setAttribute(name, translated);
    });
    attributes.set(element, saved);
  });
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try { return localStorage.getItem(STORAGE_KEY) === "ne" ? "ne" : "en"; } catch { return "en"; }
  });
  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* Storage may be disabled. */ }
  }, []);
  const t = useCallback((value: string) => language === "ne" ? translateText(value) : value, [language]);

  useEffect(() => {
    document.documentElement.lang = language === "ne" ? "ne" : "en";
    const update = () => applyLanguage(document.body, language, textOriginals, attributeOriginals);
    update();
    const observer = new MutationObserver((records) => {
      // Translate inserted nodes and text React updates in place. Ignore our
      // own character-data writes so the observer cannot create a feedback loop.
      const needsUpdate = records.some((record) => {
        if (record.type === "childList") return true;
        if (record.type !== "characterData") return false;
        const text = record.target as Text;
        return text.nodeValue !== textOriginals.get(text)?.translated;
      });
      if (needsUpdate) update();
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() { return useContext(LanguageContext); }

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div className={`inline-flex shrink-0 items-center gap-2 ${compact ? "text-[11px]" : "text-xs"} font-semibold`} data-no-translate>
      <span className={language === "en" ? "text-brand-800" : "text-muted"} aria-hidden="true">EN</span>
      <button
        type="button"
        role="switch"
        aria-label={language === "ne" ? "Switch language to English" : "भाषा नेपालीमा परिवर्तन गर्नुहोस्"}
        aria-checked={language === "ne"}
        onClick={() => setLanguage(language === "en" ? "ne" : "en")}
        className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-brand-700 p-1 shadow-inner transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className={`h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200 motion-reduce:transition-none ${language === "ne" ? "translate-x-5" : "translate-x-0"}`}
        />
      </button>
      <span className={language === "ne" ? "text-brand-800" : "text-muted"} aria-hidden="true">नेपाली</span>
    </div>
  );
}
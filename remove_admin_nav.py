import sys
text = open("views/AdminPortal.tsx", encoding="utf-8").read()

bad_nav_str = """      {/* Mobile Bottom Nav */}
      {isMobile && !isMobileMenuOpen && (
        <BottomNav
          items={[
            { id: 'Oversight', label: 'Over', icon: 'dashboard' },
            { id: 'Faculty Roster', label: 'Fac', icon: 'badge' },
            { id: 'Course Mapping', label: 'Map', icon: 'account_tree' },
            { id: 'menu', label: 'More', icon: 'menu' }
          ]}
          activeItemId={activeTab === 'Oversight' || activeTab === 'Faculty Roster' || activeTab === 'Course Mapping' ? activeTab : activeTab}
          onItemSelect={(id) => {
            if (id === 'menu') setIsMobileMenuOpen(true);
            else handleTabChange(id);
          }}
          isDarkMode={isDarkMode}
        />
      )}"""

if bad_nav_str in text:
    text = text.replace(bad_nav_str, "")
    open("views/AdminPortal.tsx", "w", encoding="utf-8").write(text)
    print("Admin portal bottom nav removed.")
else:
    print("Could not find Admin Nav string exactly.")

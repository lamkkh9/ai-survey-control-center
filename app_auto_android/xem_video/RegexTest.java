public class RegexTest {
    public static void main(String[] args) {
        String cleanXPath = "//android.widget.TextView[starts-with(@resource-id, 'com.ss.android.ugc.trill:id/')]";
        java.util.regex.Pattern stepPattern = java.util.regex.Pattern.compile("^//([a-zA-Z0-9_.*$]+)(?:\\[(.+)\\])?$");
        java.util.regex.Matcher match = stepPattern.matcher(cleanXPath);
        if (match.find()) {
            System.out.println("Group 1: " + match.group(1));
            System.out.println("Group 2: " + match.group(2));
            
            String p = match.group(2);
            java.util.regex.Pattern startsWithPattern = java.util.regex.Pattern.compile("(?i)starts-with\\s*\\(\\s*@([a-zA-Z0-9_-]+)\\s*,\\s*['\"](.*?)['\"]\\s*\\)");
            java.util.regex.Matcher startsWithMatch = startsWithPattern.matcher(p);
            if (startsWithMatch.find()) {
                System.out.println("StartsWith 1: " + startsWithMatch.group(1));
                System.out.println("StartsWith 2: " + startsWithMatch.group(2));
            } else {
                System.out.println("StartsWith did not match");
            }
        } else {
            System.out.println("StepPattern did not match");
        }
    }
}

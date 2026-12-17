# Visora

Thư viện các chủ đề được trực quan hóa bằng hình động. Mỗi chủ đề là một trang trong `chu-de/`, khai báo trong `topics.json`. Web tĩnh, deploy trên Vercel.

## Tự sửa nội dung

Trên mọi trang có nút ✏️ ở góc phải dưới:

1. Bấm ✏️. Lần đầu sẽ hỏi GitHub token: tạo **fine-grained token** tại GitHub → Settings → Developer settings, chỉ chọn repo `visora`, quyền **Contents: Read and write**. Token chỉ lưu trong trình duyệt của máy đó.
2. Các khối chữ sửa được có viền cam đứt nét. Chạm vào để sửa; Enter = thêm đoạn mới, Shift+Enter = xuống dòng trong đoạn.
3. Nút **＋ Đoạn mới** / **🗑 Xóa khối** thêm hoặc xóa đoạn ngay sau/tại khối đang chọn.
4. Bấm **Lưu lên GitHub**: trang được commit vào repo, Vercel tự cập nhật sau khoảng 1 phút.

Ở trang chủ, chế độ sửa cho đổi tên, nhóm và mô tả của từng chủ đề (ghi vào `topics.json`). Chữ nằm trong hình vẽ động (SVG/JS) không sửa bằng cách này.
